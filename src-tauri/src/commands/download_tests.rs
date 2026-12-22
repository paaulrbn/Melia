use std::net::{Ipv4Addr, SocketAddr};

use axum::body::Body;
use axum::extract::State;
use axum::http::{HeaderMap, Response as HttpResponse};
use axum::Router;
use tokio::io::AsyncReadExt;
use tokio::net::TcpListener;

use super::super::http::build_client;
use super::*;

/// What the fake media server currently serves, and the `Range` headers it received.
#[derive(Clone)]
struct ServerFile {
    data: Vec<u8>,
    etag: &'static str,
    honors_if_range: bool,
    /// Ranged responses carry at most this many bytes, without ending in an error.
    range_limit: Option<usize>,
    ranges: Vec<Option<String>>,
}

impl ServerFile {
    fn new(seed: u8, len: usize, etag: &'static str) -> Self {
        Self {
            data: (0..len).map(|i| (i % 251) as u8 ^ seed).collect(),
            etag,
            honors_if_range: true,
            range_limit: None,
            ranges: Vec::new(),
        }
    }
}

type Shared = Arc<Mutex<ServerFile>>;

async fn serve_file(State(file): State<Shared>, headers: HeaderMap) -> HttpResponse<Body> {
    let mut file = file.lock().unwrap();
    let text = |name: header::HeaderName| headers.get(name).and_then(|v| v.to_str().ok()).map(str::to_string);
    let range = text(header::RANGE);
    file.ranges.push(range.clone());

    let total = file.data.len();
    let outdated = file.honors_if_range && text(header::IF_RANGE).is_some_and(|v| v != file.etag);
    let from = range
        .filter(|_| !outdated)
        .and_then(|r| r.strip_prefix("bytes=")?.strip_suffix('-')?.parse::<usize>().ok());

    let response = HttpResponse::builder().header(header::ETAG, file.etag);
    match from {
        None => response.status(200).body(Body::from(file.data.clone())),
        Some(from) if from >= total => response
            .status(416)
            .header(header::CONTENT_RANGE, format!("bytes */{total}"))
            .body(Body::empty()),
        Some(from) => {
            let end = file.range_limit.map_or(total, |limit| total.min(from + limit));
            response
                .status(206)
                .header(header::CONTENT_RANGE, format!("bytes {from}-{}/{total}", total - 1))
                .body(Body::from(file.data[from..end].to_vec()))
        }
    }
    .unwrap()
}

struct Fixture {
    dir: PathBuf,
    path: PathBuf,
    store: ResumeStore,
    file: Shared,
    url: String,
}

impl Fixture {
    async fn new(name: &str, file: ServerFile) -> Self {
        let dir = std::env::temp_dir().join(format!("melia-download-{}-{name}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();

        let file = Arc::new(Mutex::new(file));
        let listener = TcpListener::bind(SocketAddr::from((Ipv4Addr::LOCALHOST, 0))).await.unwrap();
        let url = format!("http://{}/film.mkv", listener.local_addr().unwrap());
        let app = Router::new().route("/film.mkv", axum::routing::get(serve_file)).with_state(file.clone());
        tokio::spawn(async move { axum::serve(listener, app).await });

        Self {
            path: dir.join("film.mkv"),
            store: ResumeStore::new(Some(dir.join("downloads.json"))),
            dir,
            file,
            url,
        }
    }

    async fn download_from(&self, url: &str, cancel: bool) -> Result<(), DownloadError> {
        let client = build_client();
        let cancel_flag = AtomicBool::new(cancel);
        let delete_on_cancel = AtomicBool::new(cancel);
        let cancel_notify = Notify::new();
        Transfer {
            client: &client,
            url,
            authorization: None,
            path: &self.path,
            store: &self.store,
            cancel_flag: &cancel_flag,
            delete_on_cancel: &delete_on_cancel,
            cancel_notify: &cancel_notify,
        }
        .run(|_, _, _| {})
        .await
    }

    async fn download(&self) -> Result<(), DownloadError> {
        self.download_from(&self.url, false).await
    }

    fn local(&self) -> Vec<u8> {
        std::fs::read(&self.path).unwrap()
    }

    /// Leaves a partial file behind, as an interrupted download would.
    fn truncate(&self, len: u64) {
        std::fs::OpenOptions::new().write(true).open(&self.path).unwrap().set_len(len).unwrap();
    }

    fn ranges(&self) -> Vec<Option<String>> {
        std::mem::take(&mut self.file.lock().unwrap().ranges)
    }
}

impl Drop for Fixture {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.dir);
    }
}

fn range(from: u64) -> Option<String> {
    Some(format!("bytes={from}-"))
}

fn code(result: Result<(), DownloadError>) -> (&'static str, String) {
    let error = result.expect_err("the download should fail");
    (error.code, error.message)
}

#[tokio::test]
async fn downloads_a_whole_file_and_remembers_it() {
    let server = ServerFile::new(0, 100_000, "\"v1\"");
    let fixture = Fixture::new("whole", server.clone()).await;
    assert!(fixture.download().await.is_ok());
    assert_eq!(fixture.local(), server.data);
    let identity = fixture.store.get(&fixture.path).unwrap();
    assert_eq!(identity.size, Some(100_000));
    assert_eq!(identity.etag.as_deref(), Some("\"v1\""));
    assert_eq!(fixture.ranges(), [None]);
}

#[tokio::test]
async fn resumes_the_same_file() {
    let server = ServerFile::new(0, 100_000, "\"v1\"");
    let fixture = Fixture::new("resume", server.clone()).await;
    assert!(fixture.download().await.is_ok());
    fixture.truncate(40_000);
    fixture.ranges();

    assert!(fixture.download().await.is_ok());
    assert_eq!(fixture.local(), server.data);
    assert_eq!(fixture.ranges(), [range(40_000)]);
}

#[tokio::test]
async fn starts_over_when_the_file_was_replaced() {
    for honors_if_range in [true, false] {
        let fixture = Fixture::new(&format!("replaced-{honors_if_range}"), ServerFile::new(0, 100_000, "\"v1\"")).await;
        assert!(fixture.download().await.is_ok());
        fixture.truncate(40_000);

        let mut replacement = ServerFile::new(0x5a, 100_000, "\"v2\"");
        replacement.honors_if_range = honors_if_range;
        *fixture.file.lock().unwrap() = replacement.clone();

        assert!(fixture.download().await.is_ok());
        assert_eq!(fixture.local(), replacement.data);
        let expected = if honors_if_range { vec![range(40_000)] } else { vec![range(40_000), None] };
        assert_eq!(fixture.ranges(), expected);
        assert_eq!(fixture.store.get(&fixture.path).unwrap().etag.as_deref(), Some("\"v2\""));
    }
}

#[tokio::test]
async fn starts_over_a_partial_file_of_unknown_origin() {
    let server = ServerFile::new(0, 100_000, "\"v1\"");
    let fixture = Fixture::new("unknown", server.clone()).await;
    std::fs::write(&fixture.path, vec![7u8; 40_000]).unwrap();

    assert!(fixture.download().await.is_ok());
    assert_eq!(fixture.local(), server.data);
    assert_eq!(fixture.ranges(), [range(40_000), None]);
}

#[tokio::test]
async fn recognizes_a_complete_file() {
    let server = ServerFile::new(0, 100_000, "\"v1\"");
    let fixture = Fixture::new("complete", server.clone()).await;
    std::fs::write(&fixture.path, &server.data).unwrap();

    assert!(fixture.download().await.is_ok());
    assert_eq!(fixture.store.get(&fixture.path).unwrap().size, Some(100_000));
    assert!(fixture.download().await.is_ok());
    assert_eq!(fixture.local(), server.data);
    assert_eq!(fixture.ranges(), [range(100_000), range(100_000)]);
}

#[tokio::test]
async fn a_stream_shorter_than_announced_is_not_a_success() {
    let server = ServerFile::new(0, 100_000, "\"v1\"");
    let fixture = Fixture::new("short", server.clone()).await;
    assert!(fixture.download().await.is_ok());
    fixture.truncate(40_000);
    fixture.file.lock().unwrap().range_limit = Some(1_000);

    assert_eq!(code(fixture.download().await).0, "CONNECTION_LOST");
    assert_eq!(fixture.local(), server.data[..41_000]);
}

#[tokio::test]
async fn a_cut_connection_keeps_the_partial_file() {
    let fixture = Fixture::new("cut", ServerFile::new(0, 1, "\"v1\"")).await;
    let listener = TcpListener::bind(SocketAddr::from((Ipv4Addr::LOCALHOST, 0))).await.unwrap();
    let url = format!("http://{}/film.mkv", listener.local_addr().unwrap());
    tokio::spawn(async move {
        let (mut socket, _) = listener.accept().await.unwrap();
        let _ = socket.read(&mut [0u8; 4096]).await;
        let head = "HTTP/1.1 200 OK\r\nContent-Length: 100\r\nETag: \"v1\"\r\n\r\n";
        socket.write_all(head.as_bytes()).await.unwrap();
        socket.write_all(&[1u8; 40]).await.unwrap();
        socket.shutdown().await.unwrap();
    });

    assert_eq!(code(fixture.download_from(&url, false).await).0, "CONNECTION_LOST");
    assert_eq!(fixture.local().len(), 40);
    assert_eq!(fixture.store.get(&fixture.path).unwrap().size, Some(100));
}

#[tokio::test]
async fn reports_a_missing_file_in_plain_words() {
    let fixture = Fixture::new("missing", ServerFile::new(0, 1, "\"v1\"")).await;
    let url = fixture.url.replace("film.mkv", "other.mkv");
    let (error_code, message) = code(fixture.download_from(&url, false).await);
    assert_eq!(error_code, "FAILED");
    assert_eq!(message, "Fichier introuvable sur le serveur");
    assert!(!fixture.path.exists());
}

#[tokio::test]
async fn cancelling_with_deletion_removes_the_file_and_its_record() {
    let fixture = Fixture::new("cancel", ServerFile::new(0, 1_000, "\"v1\"")).await;
    assert!(fixture.download().await.is_ok());

    assert_eq!(code(fixture.download_from(&fixture.url, true).await).0, "CANCELLED");
    assert!(!fixture.path.exists());
    assert_eq!(fixture.store.get(&fixture.path), None);
}

#[tokio::test]
async fn a_failed_deletion_keeps_the_record() {
    let fixture = Fixture::new("undeletable", ServerFile::new(0, 1, "\"v1\"")).await;
    // A folder in place of the file: removing it as a file fails on every system.
    std::fs::create_dir(&fixture.path).unwrap();
    let identity = RemoteIdentity {
        size: Some(10),
        ..Default::default()
    };
    fixture.store.set(&fixture.path, identity.clone());

    assert_eq!(code(fixture.download_from(&fixture.url, true).await).0, "CANCELLED");
    assert_eq!(fixture.store.get(&fixture.path), Some(identity));
}

/// An old and a current download folder, plus one that is not allowed.
struct Folders {
    base: PathBuf,
    roots: Vec<PathBuf>,
}

impl Folders {
    fn new(name: &str) -> Self {
        let base = std::env::temp_dir().join(format!("melia-folders-{}-{name}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        std::fs::create_dir_all(&base).unwrap();
        let roots = vec![base.join("new"), base.join("old")];
        Self { base, roots }
    }

    fn file(&self, folder: &str, filename: &str) -> String {
        let path = resolve_download_path(filename, &self.base.join(folder));
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(&path, b"partial").unwrap();
        path.to_string_lossy().into_owned()
    }
}

impl Drop for Folders {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.base);
    }
}

const EPISODE: &str = "Show: Part 2/Season 01/Show - S01E01.mkv";

#[test]
fn continues_the_partial_file_of_an_old_folder() {
    let folders = Folders::new("old");
    let partial = folders.file("old", EPISODE);
    let target = resume_target(&partial, EPISODE, &folders.roots).unwrap();
    // Returned as given: no canonical form reaches the webview.
    assert_eq!(target.to_str(), Some(partial.as_str()));
}

#[test]
fn ignores_a_partial_file_that_cannot_be_trusted() {
    let folders = Folders::new("refused");
    let elsewhere = folders.file("elsewhere", EPISODE);
    assert_eq!(resume_target(&elsewhere, EPISODE, &folders.roots), None);

    let absent = resolve_download_path(EPISODE, &folders.roots[1]);
    assert_eq!(resume_target(&absent.to_string_lossy(), EPISODE, &folders.roots), None);
    std::fs::create_dir_all(&absent).unwrap();
    assert_eq!(resume_target(&absent.to_string_lossy(), EPISODE, &folders.roots), None);

    let other = folders.file("old", "Show: Part 2/Season 01/Show - S01E02.mkv");
    assert_eq!(resume_target(&other, EPISODE, &folders.roots), None);
    // Same file name, but not in the folders of that episode.
    let flat = folders.file("old", "Show - S01E01.mkv");
    assert_eq!(resume_target(&flat, EPISODE, &folders.roots), None);
    assert_eq!(resume_target(&flat, "..", &folders.roots), None);
    assert_eq!(resume_target("", EPISODE, &folders.roots), None);
}

#[test]
fn failure_messages_are_short_french() {
    assert_eq!(disk_message(ErrorKind::StorageFull), "Disque plein");
    assert_eq!(disk_message(ErrorKind::PermissionDenied), "Accès au dossier refusé");
    assert_eq!(disk_message(ErrorKind::Other), "Écriture du fichier impossible");
    assert_eq!(status_message(StatusCode::NOT_FOUND), "Fichier introuvable sur le serveur");
    assert_eq!(status_message(StatusCode::UNAUTHORIZED), "Accès refusé par le serveur");
    assert_eq!(status_message(StatusCode::FORBIDDEN), "Accès refusé par le serveur");
    assert_eq!(status_message(StatusCode::INTERNAL_SERVER_ERROR), "Erreur du serveur (500)");
}
