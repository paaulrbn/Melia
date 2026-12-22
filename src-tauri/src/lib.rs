use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use tauri::Manager;

mod commands;
use commands::*;
#[cfg(target_os = "macos")]
mod mouse_nav;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let http_client = build_client();
    let runtime = RuntimeState::default();

    let builder = tauri::Builder::default();

    // Must stay the first plugin: a second launch exits there, after handing its link over.
    #[cfg(not(target_os = "macos"))]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
        if let Some(window) = app.get_webview_window("main") {
            let _ = window.show();
            let _ = window.unminimize();
            let _ = window.set_focus();
        }
    }));

    builder
        .plugin(tauri_plugin_deep_link::init())
        .setup({
            let http_client = http_client.clone();
            let runtime = runtime.clone();
            move |app| {
                #[cfg(any(windows, target_os = "linux"))]
                {
                    use tauri_plugin_deep_link::DeepLinkExt;
                    let _ = app.deep_link().register_all();
                }
                #[cfg(target_os = "macos")]
                mouse_nav::install(app.handle());
                let player_proxy = proxy::start(http_client, runtime)?;
                app.manage(player_proxy);
                Ok(())
            }
        })
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(DownloadState(Arc::new(Mutex::new(HashMap::new()))))
        .manage(HttpState(http_client))
        .manage(runtime)
        .invoke_handler(tauri::generate_handler![
            play_video,
            list_players,
            pick_player,
            set_player,
            download_video,
            get_config,
            get_secrets,
            set_secrets,
            read_legacy_secrets,
            delete_legacy_secrets,
            set_api_config,
            set_download_dir,
            radarr_request,
            sonarr_request,
            tmdb_request,
            tmdb_thumbnail,
            cancel_download,
            get_download_path,
            stat_downloads,
            check_update,
            install_update,
            get_app_info,
            select_folder,
            open_folder,
            open_letterboxd,
            check_file_exists,
            delete_file,
            scan_local_episodes
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
