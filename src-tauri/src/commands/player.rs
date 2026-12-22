use std::path::{Path, PathBuf};
use std::process::Command;
use url::Url;

use super::proxy::PlayerProxy;
use super::settings::RuntimeState;
use super::system::{ensure_under_roots, external_path, run_blocking};

#[cfg(target_os = "macos")]
const NO_PLAYER_ERROR: &str = "Impossible de lancer un lecteur vidéo. Veuillez installer IINA, VLC ou mpv.";
#[cfg(not(target_os = "macos"))]
const NO_PLAYER_ERROR: &str = "Impossible de lancer un lecteur vidéo. Veuillez installer mpv ou VLC.";

#[derive(serde::Serialize, Clone, Debug, PartialEq)]
pub struct PlayerApp {
    pub name: String,
    pub path: String,
}

/// Media server URLs go through the local proxy (credentials stay in Rust);
/// anything else must be a local file inside the download folder.
fn player_target(input: &str, runtime: &RuntimeState, proxy: &PlayerProxy) -> Result<String, String> {
    if input.starts_with("http://") || input.starts_with("https://") {
        let parsed = Url::parse(input).map_err(|_| "URL de lecture invalide".to_string())?;
        let origin = runtime.api_config().media_origin()?;
        if parsed.scheme() != "https"
            || parsed.host_str() != origin.host_str()
            || parsed.port_or_known_default() != origin.port_or_known_default()
        {
            return Err("Source de lecture non autorisée".to_string());
        }
        let mut path_and_query = parsed.path().to_string();
        if let Some(query) = parsed.query() {
            path_and_query.push('?');
            path_and_query.push_str(query);
        }
        return Ok(proxy.local_url(&path_and_query));
    }

    let local = ensure_under_roots(input, &runtime.allowed_roots())?;
    Ok(external_path(&local))
}

/// Known players, in the order of the automatic choice, each with the places it is usually installed.
fn known_players() -> Vec<(&'static str, Vec<PathBuf>)> {
    #[cfg(target_os = "macos")]
    {
        let mut app_dirs = vec![PathBuf::from("/Applications")];
        if let Some(home) = dirs::home_dir() {
            app_dirs.push(home.join("Applications"));
        }
        let bundle = |name: &str| -> Vec<PathBuf> { app_dirs.iter().map(|d| d.join(format!("{name}.app"))).collect() };
        let mut mpv = bundle("mpv");
        mpv.push("/opt/homebrew/bin/mpv".into());
        mpv.push("/usr/local/bin/mpv".into());
        vec![("IINA", bundle("IINA")), ("VLC", bundle("VLC")), ("mpv", mpv)]
    }

    #[cfg(target_os = "windows")]
    {
        let program_files: Vec<PathBuf> = ["ProgramFiles", "ProgramW6432", "ProgramFiles(x86)"]
            .iter()
            .filter_map(std::env::var_os)
            .map(PathBuf::from)
            .collect();
        let under = |relatives: &[&str]| -> Vec<PathBuf> {
            relatives
                .iter()
                .flat_map(|rel| program_files.iter().map(move |dir| dir.join(rel)))
                .collect()
        };
        let mut mpv = in_path("mpv.exe");
        mpv.extend(under(&[r"mpv\mpv.exe"]));
        vec![
            ("mpv", mpv),
            ("VLC", under(&[r"VideoLAN\VLC\vlc.exe"])),
            ("MPC-HC", under(&[r"MPC-HC\mpc-hc64.exe", r"MPC-HC\mpc-hc.exe"])),
            ("PotPlayer", under(&[r"DAUM\PotPlayer\PotPlayerMini64.exe", r"DAUM\PotPlayer\PotPlayerMini.exe"])),
        ]
    }

    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    {
        vec![("mpv", in_path("mpv")), ("VLC", in_path("vlc"))]
    }
}

#[cfg(not(target_os = "macos"))]
fn in_path(program: &str) -> Vec<PathBuf> {
    std::env::var_os("PATH")
        .map(|paths| std::env::split_paths(&paths).map(|dir| dir.join(program)).collect())
        .unwrap_or_default()
}

fn detect_players() -> Vec<PlayerApp> {
    known_players()
        .into_iter()
        .filter_map(|(name, candidates)| {
            candidates.into_iter().find(|path| path.exists()).map(|path| PlayerApp {
                name: name.to_string(),
                path: path.to_string_lossy().to_string(),
            })
        })
        .collect()
}

fn player_flags(player: &Path) -> &'static [&'static str] {
    let stem = player.file_stem().and_then(|s| s.to_str()).unwrap_or("").to_ascii_lowercase();
    match stem.as_str() {
        "mpv" => &["--fullscreen", "--force-window=immediate"],
        "vlc" => &["--fullscreen"],
        _ => &[],
    }
}

fn is_app_bundle(path: &Path) -> bool {
    path.extension().is_some_and(|ext| ext.eq_ignore_ascii_case("app"))
}

fn launch(player: &Path, target: &str) -> Result<(), String> {
    if cfg!(target_os = "macos") && is_app_bundle(player) {
        let status = Command::new("open")
            .arg("-a")
            .arg(player)
            .arg(target)
            .status()
            .map_err(|e| e.to_string())?;
        return if status.success() { Ok(()) } else { Err(format!("open: {status}")) };
    }
    Command::new(player)
        .args(player_flags(player))
        .arg(target)
        .spawn()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

fn player_name(player: &Path) -> String {
    player
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| player.to_string_lossy().to_string())
}

/// A detected player, or an application chosen with the picker: an `.app` bundle on macOS,
/// an `.exe` on Windows. Never a file from the download folders, which hold downloaded content.
fn validate_player(path: &Path, detected: &[PlayerApp], roots: &[PathBuf]) -> Result<PathBuf, String> {
    let as_string = path.to_string_lossy();
    if detected.iter().any(|p| p.path == as_string) {
        return Ok(path.to_path_buf());
    }
    let shape_ok = if cfg!(target_os = "macos") {
        path.is_dir() && is_app_bundle(path)
    } else if cfg!(target_os = "windows") {
        path.is_file() && path.extension().is_some_and(|ext| ext.eq_ignore_ascii_case("exe"))
    } else {
        path.is_file()
    };
    if !shape_ok {
        return Err("Lecteur vidéo introuvable".to_string());
    }
    if ensure_under_roots(&as_string, roots).is_ok() {
        return Err("Ce fichier ne peut pas servir de lecteur vidéo".to_string());
    }
    Ok(path.to_path_buf())
}

#[tauri::command]
pub async fn list_players() -> Result<Vec<PlayerApp>, String> {
    run_blocking(detect_players).await
}

#[tauri::command]
pub async fn pick_player() -> Result<Option<String>, String> {
    let mut dialog = rfd::AsyncFileDialog::new().set_title("Choisir le lecteur vidéo");
    #[cfg(target_os = "macos")]
    {
        dialog = dialog.add_filter("Applications", &["app"]).set_directory("/Applications");
    }
    #[cfg(target_os = "windows")]
    {
        dialog = dialog.add_filter("Applications", &["exe"]);
        if let Some(dir) = std::env::var_os("ProgramFiles") {
            dialog = dialog.set_directory(dir);
        }
    }
    let file = dialog.pick_file().await;
    Ok(file.map(|f| f.path().to_string_lossy().to_string()))
}

/// `None` or an empty path: automatic choice.
#[tauri::command]
pub async fn set_player(runtime: tauri::State<'_, RuntimeState>, path: Option<String>) -> Result<(), String> {
    let Some(path) = path.filter(|p| !p.trim().is_empty()) else {
        return runtime.set_player(None);
    };
    let roots = runtime.allowed_roots();
    let player = run_blocking(move || validate_player(Path::new(&path), &detect_players(), &roots)).await??;
    runtime.set_player(Some(player))
}

#[tauri::command]
pub async fn play_video(
    runtime: tauri::State<'_, RuntimeState>,
    proxy: tauri::State<'_, PlayerProxy>,
    url: String,
) -> Result<(), String> {
    let target = player_target(&url, &runtime, &proxy)?;
    let chosen = runtime.player();
    run_blocking(move || match chosen {
        Some(player) => launch(&player, &target)
            .map_err(|_| format!("Impossible d’ouvrir la vidéo avec {}.", player_name(&player))),
        None => detect_players()
            .iter()
            .find_map(|p| launch(Path::new(&p.path), &target).ok())
            .ok_or_else(|| NO_PLAYER_ERROR.to_string()),
    })
    .await?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn flags_follow_the_player() {
        assert_eq!(player_flags(Path::new("/opt/homebrew/bin/mpv")), ["--fullscreen", "--force-window=immediate"]);
        assert_eq!(player_flags(Path::new("/usr/bin/vlc")), ["--fullscreen"]);
        assert!(player_flags(Path::new("/Applications/IINA.app")).is_empty());
    }

    #[test]
    fn names_come_from_the_file() {
        assert_eq!(player_name(Path::new("/Applications/Infuse 7.app")), "Infuse 7");
    }

    #[test]
    fn rejects_missing_players() {
        let missing = std::env::temp_dir().join("melia-no-such-player.app");
        assert!(validate_player(&missing, &[], &[]).is_err());
    }

    #[test]
    fn rejects_files_from_the_download_folder() {
        let root = std::env::temp_dir().join("melia-player-root-test");
        std::fs::create_dir_all(&root).unwrap();
        let name = if cfg!(target_os = "macos") { "Fake.app" } else { "fake.exe" };
        let fake = root.join(name);
        if cfg!(target_os = "macos") {
            std::fs::create_dir_all(&fake).unwrap();
        } else {
            std::fs::write(&fake, b"").unwrap();
        }
        assert!(validate_player(&fake, &[], std::slice::from_ref(&root)).is_err());
        assert!(validate_player(&fake, &[], &[]).is_ok());
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn accepts_detected_players() {
        let detected = vec![PlayerApp { name: "mpv".into(), path: "/opt/homebrew/bin/mpv".into() }];
        assert!(validate_player(Path::new("/opt/homebrew/bin/mpv"), &detected, &[]).is_ok());
    }
}
