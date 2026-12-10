use base64::{engine::general_purpose::STANDARD, Engine as _};
use url::Url;

use super::http::{HttpState, API_TIMEOUT};
use super::settings::RuntimeState;

const TMDB_API: &str = "https://api.themoviedb.org/3";
const TMDB_THUMBNAIL: &str = "https://image.tmdb.org/t/p/w92";

/// Only `/movie/{id}`, `/tv/{id}` and their `/images` are reachable: no other endpoint, host or traversal.
fn validate_tmdb_path(path: &str) -> Result<(), String> {
    let rest = path
        .strip_prefix("/movie/")
        .or_else(|| path.strip_prefix("/tv/"))
        .unwrap_or("");
    let id = rest.strip_suffix("/images").unwrap_or(rest);
    if !id.is_empty() && id.len() <= 12 && id.chars().all(|c| c.is_ascii_digit()) {
        Ok(())
    } else {
        Err("Chemin TMDB invalide".to_string())
    }
}

/// Request to TMDB with the key held on the Rust side. A v3 key goes in the query string,
/// a v4 read token in the `Authorization` header; transport errors are stripped of the URL
/// so the key cannot leak into the UI.
#[tauri::command]
pub async fn tmdb_request(
    http: tauri::State<'_, HttpState>,
    runtime: tauri::State<'_, RuntimeState>,
    path: String,
) -> Result<String, String> {
    validate_tmdb_path(&path)?;
    let key = runtime.api_config().tmdb_key;
    let key = key.trim();
    if key.is_empty() {
        return Err("TMDB n'est pas configuré".to_string());
    }

    let mut url = Url::parse(&format!("{}{}", TMDB_API, path)).map_err(|_| "URL TMDB invalide".to_string())?;
    let is_token = key.starts_with("eyJ");
    if !is_token {
        url.query_pairs_mut().append_pair("api_key", key);
    }
    let mut request = http.0.get(url).timeout(API_TIMEOUT);
    if is_token {
        request = request.bearer_auth(key);
    }

    let response = request
        .send()
        .await
        .map_err(|e| format!("TMDB injoignable : {}", e.without_url()))?;
    let status = response.status();
    if status == reqwest::StatusCode::UNAUTHORIZED {
        return Err("Clé API TMDB invalide".to_string());
    }
    let text = response
        .text()
        .await
        .map_err(|e| format!("Réponse TMDB illisible : {}", e.without_url()))?;
    if !status.is_success() {
        return Err(format!("TMDB error ({})", status));
    }
    Ok(text)
}

/// `/abc123.jpg`: one file name, no folder, no traversal.
fn validate_poster_path(path: &str) -> bool {
    path.strip_prefix('/').is_some_and(|name| {
        !name.is_empty()
            && name.len() <= 64
            && name.chars().all(|c| c.is_ascii_alphanumeric() || c == '.')
            && !name.contains("..")
    })
}

/// Small thumbnail of a poster, base64: the webview reads its pixels to spot near-identical
/// posters, which a cross-origin image would not allow.
#[tauri::command]
pub async fn tmdb_thumbnail(http: tauri::State<'_, HttpState>, path: String) -> Result<String, String> {
    if !validate_poster_path(&path) {
        return Err("Chemin d'affiche invalide".to_string());
    }
    let response = http
        .0
        .get(format!("{}{}", TMDB_THUMBNAIL, path))
        .timeout(API_TIMEOUT)
        .send()
        .await
        .map_err(|e| format!("TMDB injoignable : {}", e.without_url()))?;
    if !response.status().is_success() {
        return Err(format!("TMDB error ({})", response.status()));
    }
    let bytes = response
        .bytes()
        .await
        .map_err(|e| format!("Réponse TMDB illisible : {}", e.without_url()))?;
    Ok(STANDARD.encode(bytes))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_the_movie_and_images_paths() {
        assert!(validate_tmdb_path("/movie/603/images").is_ok());
        assert!(validate_tmdb_path("/movie/603").is_ok());
    }

    #[test]
    fn accepts_the_series_and_images_paths() {
        assert!(validate_tmdb_path("/tv/603/images").is_ok());
        assert!(validate_tmdb_path("/tv/603").is_ok());
    }

    #[test]
    fn rejects_everything_else() {
        for path in [
            "/movie/",
            "/movie/603/credits",
            "/movie//images",
            "/movie/6 3/images",
            "/movie/../images",
            "/tv/603/credits",
            "/tv//images",
            "/movie/603/images?x=1",
            "https://evil.example/movie/1/images",
        ] {
            assert!(validate_tmdb_path(path).is_err(), "{path} should be rejected");
        }
    }

    #[test]
    fn poster_paths_are_a_single_file_name() {
        assert!(validate_poster_path("/qJ2tW6WMUDux911r6m7haRef0WH.jpg"));
        for path in ["", "/", "abc.jpg", "/a/b.jpg", "/../x.jpg", "/a b.jpg", "/a.jpg?x=1"] {
            assert!(!validate_poster_path(path), "{path} should be rejected");
        }
    }
}
