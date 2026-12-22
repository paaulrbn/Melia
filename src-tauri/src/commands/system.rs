use std::io::ErrorKind;
use std::path::{Component, Path, PathBuf};
use std::process::Command;
use tauri::AppHandle;

use super::resume::{identity_key, Identities, ResumeStore};
use super::settings::{default_download_root, RuntimeState};

const OUTSIDE_ROOT_ERROR: &str = "Chemin hors du dossier de téléchargement";

/// Canonicalizes the deepest existing ancestor of `path`, then re-appends the missing tail.
/// Works for files that do not exist yet or no longer exist.
pub(super) fn canonicalize_lenient(path: &Path) -> PathBuf {
    let mut tail = Vec::new();
    let mut current = path.to_path_buf();
    loop {
        if let Ok(canonical) = current.canonicalize() {
            let mut result = canonical;
            for part in tail.iter().rev() {
                result.push(part);
            }
            return result;
        }
        match (current.file_name().map(|n| n.to_os_string()), current.parent().map(|p| p.to_path_buf())) {
            (Some(name), Some(parent)) => {
                tail.push(name);
                current = parent;
            }
            _ => return path.to_path_buf(),
        }
    }
}

/// Returns the canonical path when it is inside `root` (or equal to it), an error otherwise.
pub fn ensure_under_root(path: &str, root: &Path) -> Result<PathBuf, String> {
    let candidate = Path::new(path);
    if path.trim().is_empty() || candidate.components().any(|c| matches!(c, Component::ParentDir)) {
        return Err(OUTSIDE_ROOT_ERROR.to_string());
    }
    let canonical = canonicalize_lenient(candidate);
    let canonical_root = canonicalize_lenient(root);
    if canonical.starts_with(&canonical_root) {
        Ok(canonical)
    } else {
        Err(OUTSIDE_ROOT_ERROR.to_string())
    }
}

/// On Windows `canonicalize` returns verbatim paths (`\\?\C:\...`, `\\?\UNC\server\share\...`).
/// Explorer, mpv and VLC handle them badly: external programs get the plain form, while internal
/// comparisons keep the canonical one.
pub fn strip_verbatim_prefix(path: &str) -> String {
    if let Some(rest) = path.strip_prefix(r"\\?\UNC\") {
        format!(r"\\{}", rest)
    } else if let Some(rest) = path.strip_prefix(r"\\?\") {
        rest.to_string()
    } else {
        path.to_string()
    }
}

/// Path as a string, ready to be handed to an external program.
pub fn external_path(path: &Path) -> String {
    strip_verbatim_prefix(&path.to_string_lossy())
}

/// Same as `ensure_under_root`, accepting any of the allowed folders (current and previous ones).
pub fn ensure_under_roots(path: &str, roots: &[PathBuf]) -> Result<PathBuf, String> {
    roots
        .iter()
        .find_map(|root| ensure_under_root(path, root).ok())
        .ok_or_else(|| OUTSIDE_ROOT_ERROR.to_string())
}

pub async fn run_blocking<T, F>(task: F) -> Result<T, String>
where
    T: Send + 'static,
    F: FnOnce() -> T + Send + 'static,
{
    tokio::task::spawn_blocking(task).await.map_err(|e| e.to_string())
}

#[derive(serde::Serialize)]
pub struct AppInfo {
    pub version: String,
    pub default_download_dir: String,
    pub os: String,
    pub arch: String,
}

#[tauri::command]
pub fn get_app_info(app: AppHandle) -> AppInfo {
    let version = app.package_info().version.to_string();
    let default_download_dir = default_download_root().to_string_lossy().to_string();
    AppInfo {
        version,
        default_download_dir,
        os: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
    }
}

#[tauri::command]
pub async fn select_folder() -> Result<Option<String>, String> {
    let folder = rfd::AsyncFileDialog::new()
        .set_title("Choisir le dossier de téléchargement")
        .pick_folder()
        .await;

    Ok(folder.map(|f| f.path().to_string_lossy().to_string()))
}

#[tauri::command]
pub async fn open_folder(state: tauri::State<'_, RuntimeState>, path: String) -> Result<(), String> {
    let roots = state.allowed_roots();
    run_blocking(move || {
        let target = ensure_under_roots(&path, &roots)?;
        if !target.exists() {
            let _ = std::fs::create_dir_all(&target);
        }

        #[cfg(target_os = "macos")]
        let program = "open";
        #[cfg(target_os = "windows")]
        let program = "explorer";
        #[cfg(not(any(target_os = "macos", target_os = "windows")))]
        let program = "xdg-open";

        Command::new(program).arg(external_path(&target)).spawn().map_err(|e| e.to_string())?;
        Ok(())
    })
    .await?
}

/// Letterboxd page of a movie, from its TMDB id: the only address the page can open.
pub fn letterboxd_url(tmdb_id: u64) -> String {
    format!("https://letterboxd.com/tmdb/{tmdb_id}/")
}

#[tauri::command]
pub async fn open_letterboxd(tmdb_id: u64) -> Result<(), String> {
    if tmdb_id == 0 {
        return Err("Identifiant TMDB manquant".to_string());
    }
    let url = letterboxd_url(tmdb_id);
    run_blocking(move || {
        #[cfg(target_os = "macos")]
        let mut command = Command::new("open");
        #[cfg(target_os = "windows")]
        let mut command = {
            let mut command = Command::new("rundll32");
            command.arg("url.dll,FileProtocolHandler");
            command
        };
        #[cfg(not(any(target_os = "macos", target_os = "windows")))]
        let mut command = Command::new("xdg-open");

        command.arg(&url).spawn().map_err(|e| e.to_string())?;
        Ok(())
    })
    .await?
}

#[tauri::command]
pub async fn check_file_exists(state: tauri::State<'_, RuntimeState>, path: String) -> Result<bool, String> {
    let roots = state.allowed_roots();
    // A path outside every allowed folder is an error, not "missing": the caller keeps its entry.
    run_blocking(move || ensure_under_roots(&path, &roots).map(|p| p.exists())).await?
}

#[tauri::command]
pub async fn delete_file(app: AppHandle, state: tauri::State<'_, RuntimeState>, path: String) -> Result<(), String> {
    let store = ResumeStore::for_app(&app);
    let roots = state.allowed_roots();
    run_blocking(move || {
        let target = ensure_under_roots(&path, &roots)?;
        if roots.iter().any(|root| target == canonicalize_lenient(root)) {
            return Err(OUTSIDE_ROOT_ERROR.to_string());
        }
        remove_download(&target, &store)
    })
    .await?
}

/// The message is shown to the user as it is. 32 and 33 are the Windows sharing and lock
/// violations; elsewhere these numbers mean something else.
fn delete_message(kind: ErrorKind, os_code: Option<i32>, windows: bool, read_only: bool) -> &'static str {
    match kind {
        _ if windows && matches!(os_code, Some(32 | 33)) => "Fichier ouvert dans une autre application",
        ErrorKind::ReadOnlyFilesystem => "Fichier en lecture seule",
        ErrorKind::PermissionDenied if read_only => "Fichier en lecture seule",
        ErrorKind::PermissionDenied => "Accès au fichier refusé",
        _ => "Suppression du fichier impossible",
    }
}

fn remove_download(target: &Path, store: &ResumeStore) -> Result<(), String> {
    if !target.is_file() {
        return Ok(());
    }
    std::fs::remove_file(target).map_err(|e| {
        // Only Windows refuses to delete a file because of its own read-only attribute.
        let read_only = cfg!(windows) && std::fs::metadata(target).is_ok_and(|m| m.permissions().readonly());
        delete_message(e.kind(), e.raw_os_error(), cfg!(windows), read_only).to_string()
    })?;
    store.remove(target);
    Ok(())
}

#[derive(serde::Serialize, Clone, Debug)]
pub struct ScannedEpisode {
    pub series_folder: String,
    pub season_number: u32,
    pub episode_number: u32,
    pub title: Option<String>,
    pub file_path: String,
    pub file_size: u64,
    /// Size of the file on the server when it was downloaded, `None` when unknown.
    pub expected_size: Option<u64>,
}

/// Scans the configured download folder (never an arbitrary directory).
#[tauri::command]
pub async fn scan_local_episodes(
    app: AppHandle,
    state: tauri::State<'_, RuntimeState>,
) -> Result<Vec<ScannedEpisode>, String> {
    let store = ResumeStore::for_app(&app);
    let root = state.download_root();
    run_blocking(move || scan_downloads(&root, &store.load())).await
}

const VIDEO_EXTENSIONS: [&str; 7] = ["mkv", "mp4", "avi", "mov", "m4v", "webm", "ts"];

/// Every folder at the root is a series; files directly in the root are movies.
fn scan_downloads(root: &Path, identities: &Identities) -> Vec<ScannedEpisode> {
    let mut results = Vec::new();
    if let Ok(entries) = std::fs::read_dir(root) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_dir() {
                let series_folder = entry.file_name().to_string_lossy().to_string();
                scan_series_dir(&path, &series_folder, identities, &mut results);
            }
        }
    }
    results
}

fn scan_series_dir(
    dir: &std::path::Path,
    series_folder: &str,
    identities: &Identities,
    results: &mut Vec<ScannedEpisode>,
) {
    if let Ok(entries) = std::fs::read_dir(dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_dir() {
                scan_series_dir(&path, series_folder, identities, results);
            } else if path.is_file() {
                let ext = path
                    .extension()
                    .and_then(|e| e.to_str())
                    .unwrap_or("")
                    .to_lowercase();
                if VIDEO_EXTENSIONS.contains(&ext.as_str()) {
                    let file_name = path.file_name().and_then(|n| n.to_str()).unwrap_or("");
                    if let Some((season, episode, ep_title)) = parse_episode_info(file_name, &path) {
                        let size = std::fs::metadata(&path).map(|m| m.len()).unwrap_or(0);
                        let expected_size = identities.get(&identity_key(&path)).and_then(|i| i.size);
                        results.push(ScannedEpisode {
                            series_folder: series_folder.to_string(),
                            season_number: season,
                            episode_number: episode,
                            title: ep_title,
                            file_path: path.to_string_lossy().to_string(),
                            file_size: size,
                            expected_size,
                        });
                    }
                }
            }
        }
    }
}

fn parse_episode_info(file_name: &str, file_path: &std::path::Path) -> Option<(u32, u32, Option<String>)> {
    let stem = std::path::Path::new(file_name)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or(file_name);
    let chars: Vec<char> = stem.chars().collect();
    let len = chars.len();

    // 1. Look for SxxExx (e.g. S01E01, s1e2)
    for i in 0..len {
        if (chars[i] == 'S' || chars[i] == 's') && i + 1 < len {
            let mut j = i + 1;
            while j < len && chars[j].is_ascii_digit() {
                j += 1;
            }
            let s_digits = j - (i + 1);
            if (1..=4).contains(&s_digits) && j < len && (chars[j] == 'E' || chars[j] == 'e') {
                let s_str: String = chars[i + 1..j].iter().collect();
                let mut k = j + 1;
                while k < len && chars[k].is_ascii_digit() {
                    k += 1;
                }
                let e_digits = k - (j + 1);
                if (1..=4).contains(&e_digits) {
                    let e_str: String = chars[j + 1..k].iter().collect();
                    if let (Ok(s_num), Ok(e_num)) = (s_str.parse::<u32>(), e_str.parse::<u32>()) {
                        let rest: String = chars[k..].iter().collect();
                        let title = rest
                            .trim_start_matches(['-', '•', ' ', '_'])
                            .trim();
                        let title_opt = if !title.is_empty() {
                            Some(title.to_string())
                        } else {
                            None
                        };
                        return Some((s_num, e_num, title_opt));
                    }
                }
            }
        }
    }

    // 2. Fallback: check parent directory if it's "Season XX" or "Saison XX"
    let parent_name = file_path
        .parent()
        .and_then(|p| p.file_name())
        .and_then(|n| n.to_str())
        .unwrap_or("");
    let parent_lower = parent_name.to_lowercase();
    let mut season_num = None;
    if parent_lower.starts_with("season") || parent_lower.starts_with("saison") {
        let digits: String = parent_lower.chars().filter(|c| c.is_ascii_digit()).collect();
        if let Ok(s) = digits.parse::<u32>() {
            season_num = Some(s);
        }
    }

    if let Some(s_num) = season_num {
        for i in 0..len {
            if (chars[i] == 'E' || chars[i] == 'e') && i + 1 < len {
                let mut k = i + 1;
                while k < len && chars[k].is_ascii_digit() {
                    k += 1;
                }
                let e_digits = k - (i + 1);
                // Four digits only as a word of its own, so that "e1080p" stays a resolution.
                let standalone = (i == 0 || !chars[i - 1].is_alphanumeric())
                    && chars.get(k).is_none_or(|c| !c.is_alphabetic());
                if (1..=3).contains(&e_digits) || (e_digits == 4 && standalone) {
                    let e_str: String = chars[i + 1..k].iter().collect();
                    if let Ok(e_num) = e_str.parse::<u32>() {
                        return Some((s_num, e_num, None));
                    }
                }
            }
        }
    }

    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn letterboxd_url_from_tmdb_id() {
        assert_eq!(letterboxd_url(550), "https://letterboxd.com/tmdb/550/");
    }

    #[test]
    fn parses_sxxexx_with_title() {
        let path = Path::new("/x/Show/Season 01/Show - S01E02 - Pilot.mkv");
        let parsed = parse_episode_info("Show - S01E02 - Pilot.mkv", path);
        assert_eq!(parsed, Some((1, 2, Some("Pilot".to_string()))));
    }

    #[test]
    fn falls_back_to_season_folder() {
        let path = Path::new("/x/Show/Saison 03/E07.mkv");
        assert_eq!(parse_episode_info("E07.mkv", path), Some((3, 7, None)));
    }

    fn parsed_in(folder: &str, name: &str) -> Option<(u32, u32)> {
        let path = Path::new("/x/Show").join(folder).join(name);
        parse_episode_info(name, &path).map(|(season, episode, _)| (season, episode))
    }

    #[test]
    fn parses_long_season_and_episode_numbers() {
        assert_eq!(parsed_in("Season 01", "Show - S01E1001.mkv"), Some((1, 1001)));
        assert_eq!(parsed_in("Season 2020", "Show S2020E05.mkv"), Some((2020, 5)));
        assert_eq!(parsed_in("Season 01", "E1000.mkv"), Some((1, 1000)));
        assert_eq!(parsed_in("Saison 2020", "Show - E1080 - Titre.mkv"), Some((2020, 1080)));
    }

    #[test]
    fn a_resolution_is_not_an_episode_number() {
        for name in ["Name1080.mkv", "Name1080p.mkv", "Show e1080p.mkv", "Show.E2160p.mkv"] {
            assert_eq!(parsed_in("Season 01", name), None, "{name}");
        }
        assert_eq!(parsed_in("Season 01", "Name1080p E03.mkv"), Some((1, 3)));
    }

    #[test]
    fn short_numbers_stay_accepted_inside_a_word() {
        assert_eq!(parsed_in("Season 01", "ShowE05.mkv"), Some((1, 5)));
        assert_eq!(parsed_in("Season 01", "E05v2.mkv"), Some((1, 5)));
        assert_eq!(parsed_in("Season 01", "s1e2.mkv"), Some((1, 2)));
    }

    struct TempDir(PathBuf);

    impl TempDir {
        fn new(name: &str) -> Self {
            let dir = std::env::temp_dir().join(format!("melia-system-{}-{name}", std::process::id()));
            let _ = std::fs::remove_dir_all(&dir);
            std::fs::create_dir_all(&dir).unwrap();
            Self(dir)
        }

        fn file(&self, relative: &str, size: usize) -> PathBuf {
            let path = relative.split('/').fold(self.0.clone(), |path, part| path.join(part));
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(&path, vec![0u8; size]).unwrap();
            path
        }
    }

    impl Drop for TempDir {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    /// `(series, season, episode, size)` in a stable order.
    fn summary(episodes: &[ScannedEpisode]) -> Vec<(&str, u32, u32, u64)> {
        let mut rows: Vec<_> = episodes
            .iter()
            .map(|e| (e.series_folder.as_str(), e.season_number, e.episode_number, e.file_size))
            .collect();
        rows.sort_unstable();
        rows
    }

    #[test]
    fn scans_series_folders_and_their_subfolders() {
        let dir = TempDir::new("scan");
        dir.file("Show (2020)/Season 01/Show - S01E01 - Pilot.mkv", 10);
        dir.file("Show (2020)/Season 01/Show - S01E02.MP4", 20);
        dir.file("Show (2020)/Season 01/Extras/E03.m4v", 30);
        dir.file("Other/S02E1001.webm", 40);

        let episodes = scan_downloads(&dir.0, &Identities::new());
        assert_eq!(
            summary(&episodes),
            [("Other", 2, 1001, 40), ("Show (2020)", 1, 1, 10), ("Show (2020)", 1, 2, 20)]
        );
        let pilot = episodes.iter().find(|e| e.episode_number == 1).unwrap();
        assert_eq!(pilot.title.as_deref(), Some("Pilot"));
        assert_eq!(pilot.expected_size, None);
    }

    #[test]
    fn a_season_folder_names_files_without_a_season() {
        let dir = TempDir::new("season");
        dir.file("Show/Season 04/E1000.ts", 1);
        dir.file("Show/Saison 05/Extrait E02.avi", 2);
        dir.file("Show/Saison 05/E03.MOV", 3);

        let episodes = scan_downloads(&dir.0, &Identities::new());
        assert_eq!(summary(&episodes), [("Show", 4, 1000, 1), ("Show", 5, 2, 2), ("Show", 5, 3, 3)]);
    }

    #[test]
    fn ignores_what_is_not_an_episode() {
        let dir = TempDir::new("ignored");
        dir.file("Movie S01E01.mkv", 1);
        dir.file("Show/Season 01/Show - S01E01.srt", 1);
        dir.file("Show/Season 01/Show - S01E02.mkv.part", 1);
        dir.file("Show/Season 01/Show - S01E03.tmp", 1);
        dir.file("Show/Season 01/behind the scenes.mkv", 1);
        dir.file("Show/Season 01/S01E04", 1);

        assert!(scan_downloads(&dir.0, &Identities::new()).is_empty());
    }

    #[test]
    fn reports_the_size_on_the_server_when_known() {
        let dir = TempDir::new("expected");
        let partial = dir.file("Show/Season 01/S01E01.mkv", 5);
        dir.file("Show/Season 01/S01E02.mkv", 5);
        let identity = super::super::resume::RemoteIdentity {
            size: Some(100),
            ..Default::default()
        };
        let identities = Identities::from([(identity_key(&partial), identity)]);

        let mut episodes = scan_downloads(&dir.0, &identities);
        episodes.sort_by_key(|e| e.episode_number);
        let sizes: Vec<_> = episodes.iter().map(|e| (e.file_size, e.expected_size)).collect();
        assert_eq!(sizes, [(5, Some(100)), (5, None)]);
    }

    #[test]
    fn a_missing_folder_has_no_episodes() {
        let dir = TempDir::new("missing");
        assert!(scan_downloads(&dir.0.join("nowhere"), &Identities::new()).is_empty());
    }

    #[test]
    fn deletion_messages_are_short_french() {
        let other = ErrorKind::Other;
        assert_eq!(delete_message(other, Some(32), true, false), "Fichier ouvert dans une autre application");
        assert_eq!(delete_message(other, Some(33), true, false), "Fichier ouvert dans une autre application");
        assert_eq!(delete_message(other, Some(32), false, false), "Suppression du fichier impossible");
        let denied = ErrorKind::PermissionDenied;
        assert_eq!(delete_message(denied, Some(5), true, false), "Accès au fichier refusé");
        assert_eq!(delete_message(denied, Some(5), true, true), "Fichier en lecture seule");
        assert_eq!(delete_message(ErrorKind::ReadOnlyFilesystem, None, false, false), "Fichier en lecture seule");
    }

    #[test]
    fn removes_a_file_and_its_record() {
        let dir = TempDir::new("remove");
        let file = dir.file("film.mkv", 1);
        let store = ResumeStore::new(Some(dir.0.join("downloads.json")));
        store.set(&file, Default::default());

        assert_eq!(remove_download(&file, &store), Ok(()));
        assert!(!file.exists());
        assert_eq!(store.get(&file), None);
        // Already gone: nothing to report.
        assert_eq!(remove_download(&file, &store), Ok(()));
    }

    #[cfg(unix)]
    #[test]
    fn a_refused_deletion_keeps_the_record() {
        use std::os::unix::fs::PermissionsExt;

        let dir = TempDir::new("refused");
        let file = dir.file("locked/film.mkv", 1);
        let store = ResumeStore::new(Some(dir.0.join("downloads.json")));
        store.set(&file, Default::default());
        let folder = file.parent().unwrap();
        std::fs::set_permissions(folder, std::fs::Permissions::from_mode(0o555)).unwrap();

        let result = remove_download(&file, &store);
        std::fs::set_permissions(folder, std::fs::Permissions::from_mode(0o755)).unwrap();
        assert_eq!(result, Err("Accès au fichier refusé".to_string()));
        assert!(store.get(&file).is_some());
    }

    #[cfg(windows)]
    #[test]
    fn a_file_open_elsewhere_is_reported_and_kept() {
        use std::os::windows::fs::OpenOptionsExt;

        let dir = TempDir::new("open");
        let file = dir.file("film.mkv", 1);
        let store = ResumeStore::new(Some(dir.0.join("downloads.json")));
        store.set(&file, Default::default());
        // No sharing at all, as a player holding the file would do.
        let handle = std::fs::OpenOptions::new().read(true).share_mode(0).open(&file).unwrap();

        let result = remove_download(&file, &store);
        drop(handle);
        assert_eq!(result, Err("Fichier ouvert dans une autre application".to_string()));
        assert!(store.get(&file).is_some());
    }

    #[test]
    fn rejects_unparseable_names() {
        assert_eq!(parse_episode_info("movie.mkv", Path::new("/x/movie.mkv")), None);
    }

    #[test]
    fn accepts_paths_inside_root() {
        let root = std::env::temp_dir().join("melia-root-test");
        let inside = root.join("Show").join("ep.mkv");
        assert!(ensure_under_root(&inside.to_string_lossy(), &root).is_ok());
    }

    #[test]
    fn rejects_paths_outside_root() {
        let root = std::env::temp_dir().join("melia-root-test");
        let outside = std::env::temp_dir().join("elsewhere.mkv");
        assert!(ensure_under_root(&outside.to_string_lossy(), &root).is_err());
    }

    #[test]
    fn strips_windows_verbatim_prefixes() {
        assert_eq!(strip_verbatim_prefix(r"\\?\C:\Users\paul\Melia\film.mkv"), r"C:\Users\paul\Melia\film.mkv");
        assert_eq!(strip_verbatim_prefix(r"\\?\UNC\nas\media\film.mkv"), r"\\nas\media\film.mkv");
    }

    #[test]
    fn leaves_ordinary_paths_untouched() {
        assert_eq!(strip_verbatim_prefix("/Users/paul/Melia/film.mkv"), "/Users/paul/Melia/film.mkv");
        assert_eq!(strip_verbatim_prefix(r"C:\Melia\film.mkv"), r"C:\Melia\film.mkv");
    }

    #[test]
    fn accepts_any_allowed_root() {
        let current = std::env::temp_dir().join("melia-root-test");
        let previous = std::env::temp_dir().join("melia-old-root-test");
        let roots = vec![current, previous.clone()];
        let in_previous = previous.join("film.mkv");
        assert!(ensure_under_roots(&in_previous.to_string_lossy(), &roots).is_ok());
        let elsewhere = std::env::temp_dir().join("elsewhere.mkv");
        assert!(ensure_under_roots(&elsewhere.to_string_lossy(), &roots).is_err());
    }

    #[test]
    fn rejects_traversal() {
        let root = std::env::temp_dir().join("melia-root-test");
        let sneaky = root.join("..").join("elsewhere.mkv");
        assert!(ensure_under_root(&sneaky.to_string_lossy(), &root).is_err());
        assert!(ensure_under_root("", &root).is_err());
    }
}
