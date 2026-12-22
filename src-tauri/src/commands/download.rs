use std::collections::HashMap;
use std::future::Future;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use base64::{engine::general_purpose::STANDARD, Engine as _};
use reqwest::{header, Client, Response, StatusCode};
use serde::Serialize;
use tauri::{AppHandle, Emitter};
use tokio::io::AsyncWriteExt;
use tokio::sync::Notify;
use url::Url;

use super::http::HttpState;
use super::paths::resolve_download_path;
use super::resume::{RemoteIdentity, ResumeStore};
use super::settings::RuntimeState;
use super::system::ensure_under_roots;

/// Maximum silence tolerated on the connection before the download fails (partial file is kept).
const CHUNK_TIMEOUT: Duration = Duration::from_secs(30);

/// Maximum wait for the response headers (a server that accepts the connection but never answers).
const RESPONSE_TIMEOUT: Duration = Duration::from_secs(60);

const USER_AGENT: &str = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

/// Structured error sent to the webview: it matches on `code`, never on the message text.
#[derive(Serialize)]
pub struct DownloadError {
    pub code: &'static str,
    pub message: String,
}

impl DownloadError {
    fn new(code: &'static str, message: impl Into<String>) -> Self {
        Self {
            code,
            message: message.into(),
        }
    }
}

impl From<String> for DownloadError {
    fn from(message: String) -> Self {
        Self::new("FAILED", message)
    }
}

#[derive(Clone)]
pub struct ActiveDownload {
    pub cancel_flag: Arc<AtomicBool>,
    pub delete_on_cancel: Arc<AtomicBool>,
    pub cancel_notify: Arc<Notify>,
    pub file_path: PathBuf,
}

pub struct DownloadState(pub Arc<Mutex<HashMap<String, ActiveDownload>>>);

pub struct DownloadGuard {
    state: Arc<Mutex<HashMap<String, ActiveDownload>>>,
    id: String,
}

impl Drop for DownloadGuard {
    fn drop(&mut self) {
        if let Ok(mut map) = self.state.lock() {
            map.remove(&self.id);
        }
    }
}

#[derive(Clone, Serialize)]
pub struct ProgressPayload {
    pub id: String,
    pub downloaded: u64,
    pub total: Option<u64>,
    pub speed: Option<u64>,
}

#[tauri::command]
pub fn cancel_download(
    state: tauri::State<DownloadState>,
    id: String,
    delete_file: Option<bool>,
) -> Option<String> {
    let should_delete = delete_file.unwrap_or(false);
    if let Ok(map) = state.0.lock() {
        if let Some(active) = map.get(&id) {
            if should_delete {
                active.delete_on_cancel.store(true, Ordering::SeqCst);
            }
            active.cancel_flag.store(true, Ordering::SeqCst);
            active.cancel_notify.notify_one();
            return Some(active.file_path.to_string_lossy().to_string());
        }
    }
    None
}

enum ChunkEvent<C> {
    Chunk(Result<Option<C>, reqwest::Error>),
    Cancelled,
    TimedOut,
}

enum SendFailure {
    Cancelled,
    TimedOut,
    Failed(reqwest::Error),
}

/// Sends a request that pause/cancel can interrupt and that cannot hang forever.
async fn send_guarded<F>(
    request: F,
    cancel_flag: &AtomicBool,
    cancel_notify: &Notify,
) -> Result<reqwest::Response, SendFailure>
where
    F: Future<Output = Result<reqwest::Response, reqwest::Error>>,
{
    if cancel_flag.load(Ordering::SeqCst) {
        return Err(SendFailure::Cancelled);
    }
    tokio::select! {
        res = request => res.map_err(SendFailure::Failed),
        _ = cancel_notify.notified() => Err(SendFailure::Cancelled),
        _ = tokio::time::sleep(RESPONSE_TIMEOUT) => Err(SendFailure::TimedOut),
    }
}

/// Messages are shown to the user as they are, on a narrow line.
fn disk_message(kind: ErrorKind) -> &'static str {
    match kind {
        ErrorKind::StorageFull => "Disque plein",
        ErrorKind::QuotaExceeded => "Quota disque dépassé",
        ErrorKind::PermissionDenied => "Accès au dossier refusé",
        ErrorKind::ReadOnlyFilesystem => "Dossier en lecture seule",
        ErrorKind::NotFound => "Dossier introuvable",
        _ => "Écriture du fichier impossible",
    }
}

fn status_message(status: StatusCode) -> String {
    match status {
        StatusCode::NOT_FOUND => "Fichier introuvable sur le serveur".to_string(),
        StatusCode::UNAUTHORIZED | StatusCode::FORBIDDEN => "Accès refusé par le serveur".to_string(),
        _ => format!("Erreur du serveur ({})", status.as_u16()),
    }
}

fn disk_error(error: std::io::Error) -> DownloadError {
    DownloadError::new("FAILED", disk_message(error.kind()))
}

fn connection_lost() -> DownloadError {
    DownloadError::new("CONNECTION_LOST", "Connexion perdue")
}

/// Everything one transfer needs, without the Tauri runtime.
struct Transfer<'a> {
    client: &'a Client,
    url: &'a str,
    authorization: Option<&'a str>,
    path: &'a Path,
    store: &'a ResumeStore,
    cancel_flag: &'a AtomicBool,
    delete_on_cancel: &'a AtomicBool,
    cancel_notify: &'a Notify,
}

fn header_text(response: &Response, name: header::HeaderName) -> Option<String> {
    response.headers().get(name)?.to_str().ok().map(str::to_string)
}

/// First byte and total size from `bytes 10-99/100` or `bytes */100`.
fn content_range(response: &Response) -> (Option<u64>, Option<u64>) {
    let Some(value) = header_text(response, header::CONTENT_RANGE) else {
        return (None, None);
    };
    let Some((range, total)) = value.trim().trim_start_matches("bytes").trim().split_once('/') else {
        return (None, None);
    };
    let start = range.split_once('-').and_then(|(start, _)| start.trim().parse().ok());
    (start, total.trim().parse().ok())
}

fn identity_of(response: &Response, size: Option<u64>) -> RemoteIdentity {
    RemoteIdentity {
        etag: header_text(response, header::ETAG),
        last_modified: header_text(response, header::LAST_MODIFIED),
        size,
    }
}

impl Transfer<'_> {
    /// Error for a pause or a cancel; a cancel that asked for deletion also removes the partial file.
    async fn cancellation_error(&self) -> DownloadError {
        if self.delete_on_cancel.load(Ordering::SeqCst) {
            // A file that could not be removed keeps its identity: it can still be resumed.
            match tokio::fs::remove_file(self.path).await {
                Err(e) if e.kind() != ErrorKind::NotFound => {}
                _ => self.store.remove(self.path),
            }
            DownloadError::new("CANCELLED", "Téléchargement annulé")
        } else {
            DownloadError::new("PAUSED", "Téléchargement mis en pause")
        }
    }

    async fn send(&self, from: u64, if_range: Option<&str>) -> Result<Response, DownloadError> {
        let mut request = self.client.get(self.url).header(header::USER_AGENT, USER_AGENT);
        if let Some(value) = self.authorization {
            request = request.header(header::AUTHORIZATION, value);
        }
        if from > 0 {
            request = request.header(header::RANGE, format!("bytes={}-", from));
            if let Some(value) = if_range {
                request = request.header(header::IF_RANGE, value);
            }
        }
        match send_guarded(request.send(), self.cancel_flag, self.cancel_notify).await {
            Ok(response) => Ok(response),
            Err(SendFailure::Cancelled) => Err(self.cancellation_error().await),
            Err(SendFailure::TimedOut) => Err(DownloadError::new("CONNECTION_LOST", "Le serveur ne répond pas")),
            Err(SendFailure::Failed(e)) if e.is_connect() => {
                Err(DownloadError::new("CONNECTION_LOST", "Serveur injoignable"))
            }
            Err(SendFailure::Failed(_)) => Err(connection_lost()),
        }
    }

    /// Downloads `url` into `path`, resuming the partial file only when it is provably the same
    /// server file. `on_progress` receives the bytes on disk, the expected total and the speed.
    async fn run<P>(&self, mut on_progress: P) -> Result<(), DownloadError>
    where
        P: FnMut(u64, Option<u64>, Option<u64>),
    {
        let local_size = std::fs::metadata(self.path).map(|m| m.len()).unwrap_or(0);
        let known = (local_size > 0).then(|| self.store.get(self.path)).flatten();
        let mut downloaded = local_size;

        let mut response = self
            .send(downloaded, known.as_ref().and_then(RemoteIdentity::if_range))
            .await?;

        let restart = match response.status() {
            StatusCode::RANGE_NOT_SATISFIABLE if downloaded > 0 => {
                let (_, total) = content_range(&response);
                let seen = identity_of(&response, total);
                let complete = total == Some(local_size)
                    && known.as_ref().is_none_or(|k| {
                        !k.contradicts(&seen) && k.size.is_none_or(|size| size == local_size)
                    });
                if complete {
                    if known.is_none() {
                        self.store.set(self.path, seen);
                    }
                    on_progress(local_size, Some(local_size), None);
                    return Ok(());
                }
                true
            }
            StatusCode::PARTIAL_CONTENT if downloaded > 0 => {
                let (start, total) = content_range(&response);
                let seen = identity_of(&response, total);
                !known.as_ref().is_some_and(|k| {
                    start == Some(downloaded) && total.is_some() && total == k.size && !k.contradicts(&seen)
                })
            }
            _ => false,
        };
        if restart {
            downloaded = 0;
            response = self.send(0, None).await?;
        }

        let is_partial = response.status() == StatusCode::PARTIAL_CONTENT && downloaded > 0;
        if response.status() != StatusCode::OK && !is_partial {
            return Err(status_message(response.status()).into());
        }
        if !is_partial {
            downloaded = 0;
        }

        let total_size = if is_partial {
            content_range(&response).1
        } else {
            response.content_length()
        };

        let file = if is_partial {
            tokio::fs::OpenOptions::new()
                .append(true)
                .open(self.path)
                .await
                .map_err(disk_error)?
        } else {
            // Dropped before truncating: an interruption in between must not leave the old identity.
            self.store.remove(self.path);
            let file = tokio::fs::File::create(self.path).await.map_err(disk_error)?;
            self.store.set(self.path, identity_of(&response, total_size));
            file
        };

        let mut writer = tokio::io::BufWriter::with_capacity(8 * 1024 * 1024, file);

        let mut last_emit_time = std::time::Instant::now();
        let mut last_speed_calc_time = std::time::Instant::now();
        let mut last_speed_downloaded = downloaded;
        let mut current_speed: Option<u64> = None;

        loop {
            // Cancellation is raced against the network read, so pause/cancel work on a dead connection.
            let next = if self.cancel_flag.load(Ordering::SeqCst) {
                ChunkEvent::Cancelled
            } else {
                tokio::select! {
                    res = response.chunk() => ChunkEvent::Chunk(res),
                    _ = self.cancel_notify.notified() => ChunkEvent::Cancelled,
                    _ = tokio::time::sleep(CHUNK_TIMEOUT) => ChunkEvent::TimedOut,
                }
            };

            let chunk = match next {
                ChunkEvent::Chunk(Ok(Some(chunk))) => chunk,
                ChunkEvent::Chunk(Ok(None)) => break,
                ChunkEvent::Chunk(Err(_)) | ChunkEvent::TimedOut => {
                    let _ = writer.flush().await;
                    return Err(connection_lost());
                }
                ChunkEvent::Cancelled => {
                    if !self.delete_on_cancel.load(Ordering::SeqCst) {
                        let _ = writer.flush().await;
                    }
                    drop(writer);
                    return Err(self.cancellation_error().await);
                }
            };

            writer.write_all(&chunk).await.map_err(disk_error)?;
            downloaded += chunk.len() as u64;

            let speed_elapsed_ms = last_speed_calc_time.elapsed().as_millis();
            if speed_elapsed_ms >= 1000 {
                let bytes_diff = downloaded.saturating_sub(last_speed_downloaded);
                let speed_bps = (bytes_diff as f64 / (speed_elapsed_ms as f64 / 1000.0)) as u64;
                current_speed = Some(speed_bps);
                last_speed_calc_time = std::time::Instant::now();
                last_speed_downloaded = downloaded;
            }

            if last_emit_time.elapsed().as_millis() >= 1000 {
                on_progress(downloaded, total_size, current_speed);
                last_emit_time = std::time::Instant::now();
            }
        }

        writer.flush().await.map_err(disk_error)?;

        if total_size.is_some_and(|total| downloaded < total) {
            return Err(connection_lost());
        }

        on_progress(downloaded, total_size, None);
        Ok(())
    }
}

/// Partial file to continue outside the current download folder, such as the one left there when
/// the folder changed during a pause. Its end must be exactly where `filename` would be written.
fn resume_target(resume_path: &str, filename: &str, roots: &[PathBuf]) -> Option<PathBuf> {
    let relative = resolve_download_path(filename, Path::new(""));
    let path = Path::new(resume_path);
    let usable = relative.file_name().is_some()
        && path.ends_with(&relative)
        && ensure_under_roots(resume_path, roots).is_ok()
        && path.is_file();
    // The path as given, not the canonical one, which Windows prefixes with `\\?\`.
    usable.then(|| path.to_path_buf())
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn download_video(
    app: AppHandle,
    state: tauri::State<'_, DownloadState>,
    http: tauri::State<'_, HttpState>,
    runtime: tauri::State<'_, RuntimeState>,
    url: String,
    filename: String,
    id: String,
    resume_path: Option<String>,
) -> Result<String, DownloadError> {
    let file_path = resume_path
        .and_then(|known| resume_target(&known, &filename, &runtime.allowed_roots()))
        .unwrap_or_else(|| resolve_download_path(&filename, &runtime.download_root()));

    let cancel_flag = Arc::new(AtomicBool::new(false));
    let delete_on_cancel = Arc::new(AtomicBool::new(false));
    let cancel_notify = Arc::new(Notify::new());
    {
        let mut map = state
            .0
            .lock()
            .map_err(|_| "État des téléchargements indisponible".to_string())?;
        if map.contains_key(&id) {
            return Err(DownloadError::new("ALREADY_RUNNING", "Téléchargement déjà en cours"));
        }
        map.insert(
            id.clone(),
            ActiveDownload {
                cancel_flag: cancel_flag.clone(),
                delete_on_cancel: delete_on_cancel.clone(),
                cancel_notify: cancel_notify.clone(),
                file_path: file_path.clone(),
            },
        );
    }
    let _guard = DownloadGuard {
        state: state.0.clone(),
        id: id.clone(),
    };

    if let Some(parent) = file_path.parent() {
        std::fs::create_dir_all(parent).map_err(disk_error)?;
    }

    // Only the configured media server can be downloaded from; credentials are added here,
    // never carried by the URL the webview sends.
    let api_config = runtime.api_config();
    let target = Url::parse(&url).map_err(|_| "Adresse de téléchargement invalide".to_string())?;
    let origin = api_config.media_origin()?;
    if target.scheme() != "https"
        || target.host_str() != origin.host_str()
        || target.port_or_known_default() != origin.port_or_known_default()
    {
        return Err("Source non autorisée".to_string().into());
    }
    let authorization = api_config.has_media_credentials().then(|| {
        let credentials = format!("{}:{}", api_config.media_user, api_config.media_password);
        format!("Basic {}", STANDARD.encode(credentials.as_bytes()))
    });

    let store = ResumeStore::for_app(&app);
    let transfer = Transfer {
        client: &http.0,
        url: target.as_str(),
        authorization: authorization.as_deref(),
        path: &file_path,
        store: &store,
        cancel_flag: &cancel_flag,
        delete_on_cancel: &delete_on_cancel,
        cancel_notify: &cancel_notify,
    };
    transfer
        .run(|downloaded, total, speed| {
            let _ = app.emit(
                "download_progress",
                ProgressPayload {
                    id: id.clone(),
                    downloaded,
                    total,
                    speed,
                },
            );
        })
        .await?;

    Ok(file_path.to_string_lossy().to_string())
}

#[cfg(test)]
#[path = "download_tests.rs"]
mod tests;
