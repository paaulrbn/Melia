use std::collections::hash_map::RandomState;
use std::hash::{BuildHasher, Hasher};
use std::net::{Ipv4Addr, SocketAddr, TcpListener};

use axum::body::Body;
use axum::extract::{Request, State};
use axum::http::{header, HeaderMap, HeaderName, Response, StatusCode};
use axum::Router;
use base64::{engine::general_purpose::STANDARD, Engine as _};
use reqwest::Client;
use url::Url;

use super::http::has_dot_segment;
use super::settings::{ApiConfig, RuntimeState};

/// Headers forwarded from the player to the media server (Range is required for seeking).
const FORWARDED_REQUEST_HEADERS: [HeaderName; 3] = [header::RANGE, header::IF_RANGE, header::USER_AGENT];

/// Headers relayed from the media server back to the player.
const FORWARDED_RESPONSE_HEADERS: [HeaderName; 7] = [
    header::CONTENT_TYPE,
    header::CONTENT_LENGTH,
    header::CONTENT_RANGE,
    header::ACCEPT_RANGES,
    header::LAST_MODIFIED,
    header::ETAG,
    header::CONTENT_DISPOSITION,
];

/// Local playback proxy: listens on 127.0.0.1 only, on a random port, behind a random token in the path.
/// It adds the `Authorization` header so credentials never appear in the player's arguments,
/// in the process list or in the player's history.
#[derive(Clone)]
pub struct PlayerProxy {
    pub port: u16,
    pub token: String,
}

#[derive(Clone)]
struct ProxyState {
    client: Client,
    runtime: RuntimeState,
    token: String,
}

fn random_token() -> String {
    // RandomState is seeded by the OS for each process; several instances plus the clock
    // give 128 bits that other local processes cannot guess.
    let mut token = String::with_capacity(32);
    for salt in 0..2u64 {
        let mut hasher = RandomState::new().build_hasher();
        hasher.write_u64(salt);
        hasher.write_u32(std::process::id());
        if let Ok(now) = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH) {
            hasher.write_u128(now.as_nanos());
        }
        token.push_str(&format!("{:016x}", hasher.finish()));
    }
    token
}

/// Binds the listener synchronously (so the port is known immediately) and serves on the async runtime.
pub fn start(client: Client, runtime: RuntimeState) -> Result<PlayerProxy, String> {
    let listener = TcpListener::bind(SocketAddr::from((Ipv4Addr::LOCALHOST, 0))).map_err(|e| e.to_string())?;
    listener.set_nonblocking(true).map_err(|e| e.to_string())?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    let token = random_token();

    let state = ProxyState {
        client,
        runtime,
        token: token.clone(),
    };
    let app = Router::new().fallback(handle).with_state(state);

    tauri::async_runtime::spawn(async move {
        if let Ok(listener) = tokio::net::TcpListener::from_std(listener) {
            let _ = axum::serve(listener, app).await;
        }
    });

    Ok(PlayerProxy { port, token })
}

impl PlayerProxy {
    /// Local URL for a media server URL (`https://host/path?query`).
    pub fn local_url(&self, path_and_query: &str) -> String {
        format!("http://127.0.0.1:{}/{}{}", self.port, self.token, path_and_query)
    }
}

fn error_response(status: StatusCode) -> Response<Body> {
    let mut response = Response::new(Body::empty());
    *response.status_mut() = status;
    response
}

/// Splits `/TOKEN/rest/of/path` into the rest, verifying the token.
fn strip_token<'a>(path: &'a str, token: &str) -> Option<&'a str> {
    let rest = path.strip_prefix('/')?.strip_prefix(token)?;
    if rest.starts_with('/') {
        Some(rest)
    } else {
        None
    }
}

async fn handle(State(state): State<ProxyState>, request: Request) -> Response<Body> {
    relay(&state, request, ApiConfig::media_origin).await
}

/// `media_origin` is a parameter for the tests only: the app always passes the https one.
async fn relay(
    state: &ProxyState,
    request: Request,
    media_origin: fn(&ApiConfig) -> Result<Url, String>,
) -> Response<Body> {
    if request.method() != axum::http::Method::GET && request.method() != axum::http::Method::HEAD {
        return error_response(StatusCode::METHOD_NOT_ALLOWED);
    }

    let Some(upstream_path) = strip_token(request.uri().path(), &state.token) else {
        return error_response(StatusCode::NOT_FOUND);
    };
    if has_dot_segment(upstream_path) || upstream_path.contains("//") {
        return error_response(StatusCode::BAD_REQUEST);
    }

    let config = state.runtime.api_config();
    let Ok(origin) = media_origin(&config) else {
        return error_response(StatusCode::SERVICE_UNAVAILABLE);
    };
    let mut upstream_url = origin;
    upstream_url.set_path(upstream_path);
    upstream_url.set_query(request.uri().query());

    let mut upstream = state.client.request(request.method().clone(), upstream_url);
    for name in FORWARDED_REQUEST_HEADERS.iter() {
        if let Some(value) = request.headers().get(name) {
            upstream = upstream.header(name, value);
        }
    }
    if config.has_media_credentials() {
        let credentials = STANDARD.encode(format!("{}:{}", config.media_user, config.media_password));
        upstream = upstream.header(header::AUTHORIZATION, format!("Basic {}", credentials));
    }

    let response = match upstream.send().await {
        Ok(response) => response,
        Err(_) => return error_response(StatusCode::BAD_GATEWAY),
    };

    let mut headers = HeaderMap::new();
    for name in FORWARDED_RESPONSE_HEADERS.iter() {
        if let Some(value) = response.headers().get(name) {
            headers.insert(name.clone(), value.clone());
        }
    }

    let status = response.status();
    let mut out = Response::new(Body::from_stream(response.bytes_stream()));
    *out.status_mut() = status;
    *out.headers_mut() = headers;
    out
}

#[cfg(test)]
mod tests {
    use std::sync::{Arc, Mutex};

    use axum::http::Method;

    use super::super::http::build_client;
    use super::*;

    #[test]
    fn token_is_32_hex_chars_and_unique() {
        let a = random_token();
        let b = random_token();
        assert_eq!(a.len(), 32);
        assert!(a.chars().all(|c| c.is_ascii_hexdigit()));
        assert_ne!(a, b);
    }

    /// The media server is not configured: an accepted path stops at 503, a refused one at 400.
    async fn status_for(path: &str) -> StatusCode {
        let state = ProxyState {
            client: Client::new(),
            runtime: RuntimeState::default(),
            token: "tok".to_string(),
        };
        let request = Request::builder().uri(format!("/tok{path}")).body(Body::empty()).unwrap();
        handle(State(state), request).await.status()
    }

    #[tokio::test]
    async fn accepts_titles_with_dots_and_refuses_traversal() {
        for path in ["/films/Once%20Upon%20a%20Time...%20in%20Hollywood.mkv", "/films/Wall..E.mkv"] {
            assert_eq!(status_for(path).await, StatusCode::SERVICE_UNAVAILABLE, "{path}");
        }
        for path in ["/films/../secret", "/films/%2E%2e/secret", "/films/.%2e/secret", "/films//x"] {
            assert_eq!(status_for(path).await, StatusCode::BAD_REQUEST, "{path}");
        }
    }

    /// Requests received by the fake media server: method, path with query, headers.
    type Received = Arc<Mutex<Vec<(Method, String, HeaderMap)>>>;

    const MOVIE: &[u8] = b"0123456789abcdefghij";

    async fn media(State(received): State<Received>, request: Request) -> Response<Body> {
        let target = request.uri().path_and_query().map(ToString::to_string).unwrap_or_default();
        let range = request.headers().contains_key(header::RANGE);
        received
            .lock()
            .unwrap()
            .push((request.method().clone(), target.clone(), request.headers().clone()));

        let response = Response::builder()
            .header(header::SET_COOKIE, "session=secret")
            .header("x-internal", "secret");
        if target.starts_with("/missing") {
            return response.status(404).body(Body::from("nope")).unwrap();
        }
        let response = response
            .header(header::CONTENT_TYPE, "video/x-matroska")
            .header(header::ACCEPT_RANGES, "bytes")
            .header(header::ETAG, "\"v1\"");
        if range {
            // The fake server only knows the range the test asks for.
            return response
                .status(206)
                .header(header::CONTENT_RANGE, "bytes 5-9/20")
                .body(Body::from(&MOVIE[5..10]))
                .unwrap();
        }
        response
            .header(header::CONTENT_LENGTH, MOVIE.len())
            .body(Body::from(MOVIE))
            .unwrap()
    }

    async fn serve(app: Router) -> String {
        let listener = tokio::net::TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).await.unwrap();
        let address = listener.local_addr().unwrap().to_string();
        tokio::spawn(async move { axum::serve(listener, app).await });
        address
    }

    async fn media_server() -> (String, Received) {
        let received = Received::default();
        let app = Router::new().fallback(media).with_state(received.clone());
        (serve(app).await, received)
    }

    fn runtime_for(host: &str, user: &str, password: &str) -> RuntimeState {
        let runtime = RuntimeState::default();
        runtime
            .set_api_config(ApiConfig {
                media_host: host.to_string(),
                media_user: user.to_string(),
                media_password: password.to_string(),
                ..Default::default()
            })
            .unwrap();
        runtime
    }

    fn plain_origin(config: &ApiConfig) -> Result<Url, String> {
        let mut origin = config.media_origin()?;
        origin.set_scheme("http").map_err(|_| "scheme".to_string())?;
        Ok(origin)
    }

    async fn plain_handle(State(state): State<ProxyState>, request: Request) -> Response<Body> {
        relay(&state, request, plain_origin).await
    }

    /// The proxy in front of an http media server, and the base URL the player would use.
    async fn proxy_to(runtime: RuntimeState) -> String {
        let state = ProxyState {
            client: build_client(),
            runtime,
            token: "tok".to_string(),
        };
        let address = serve(Router::new().fallback(plain_handle).with_state(state)).await;
        format!("http://{address}/tok")
    }

    #[tokio::test]
    async fn adds_the_credentials_and_forwards_only_what_seeking_needs() {
        let (host, received) = media_server().await;
        let base = proxy_to(runtime_for(&host, "paul", "s3cret")).await;

        build_client()
            .get(format!("{base}/film.mkv"))
            .header(header::RANGE, "bytes=5-9")
            .header(header::IF_RANGE, "\"v1\"")
            .header(header::USER_AGENT, "Player/1.0")
            .header(header::COOKIE, "local=1")
            .header(header::AUTHORIZATION, "Basic player")
            .header("x-player", "1")
            .send()
            .await
            .unwrap();

        let received = received.lock().unwrap();
        let headers = &received[0].2;
        let expected = format!("Basic {}", STANDARD.encode("paul:s3cret"));
        assert_eq!(headers.get_all(header::AUTHORIZATION).iter().collect::<Vec<_>>(), [expected.as_str()]);
        assert_eq!(headers[header::RANGE], "bytes=5-9");
        assert_eq!(headers[header::IF_RANGE], "\"v1\"");
        assert_eq!(headers[header::USER_AGENT], "Player/1.0");
        assert!(!headers.contains_key(header::COOKIE));
        assert!(!headers.contains_key("x-player"));
    }

    #[tokio::test]
    async fn sends_no_authorization_without_credentials() {
        let (host, received) = media_server().await;
        let base = proxy_to(runtime_for(&host, "", "")).await;

        build_client()
            .get(format!("{base}/film.mkv"))
            .header(header::AUTHORIZATION, "Basic player")
            .send()
            .await
            .unwrap();

        assert!(!received.lock().unwrap()[0].2.contains_key(header::AUTHORIZATION));
    }

    #[tokio::test]
    async fn relays_a_partial_response_and_filters_its_headers() {
        let (host, _) = media_server().await;
        let base = proxy_to(runtime_for(&host, "paul", "s3cret")).await;

        let response = build_client()
            .get(format!("{base}/film.mkv"))
            .header(header::RANGE, "bytes=5-9")
            .send()
            .await
            .unwrap();

        assert_eq!(response.status(), StatusCode::PARTIAL_CONTENT);
        let headers = response.headers();
        assert_eq!(headers[header::CONTENT_RANGE], "bytes 5-9/20");
        assert_eq!(headers[header::CONTENT_TYPE], "video/x-matroska");
        assert_eq!(headers[header::ACCEPT_RANGES], "bytes");
        assert_eq!(headers[header::ETAG], "\"v1\"");
        assert!(!headers.contains_key(header::SET_COOKIE));
        assert!(!headers.contains_key("x-internal"));
        assert_eq!(&response.bytes().await.unwrap()[..], b"56789");
    }

    #[tokio::test]
    async fn answers_head_with_the_size_and_no_body() {
        let (host, received) = media_server().await;
        let base = proxy_to(runtime_for(&host, "paul", "s3cret")).await;

        let response = build_client().head(format!("{base}/film.mkv")).send().await.unwrap();

        assert_eq!(response.status(), StatusCode::OK);
        assert_eq!(response.headers()[header::CONTENT_LENGTH], "20");
        assert!(response.bytes().await.unwrap().is_empty());
        assert_eq!(received.lock().unwrap()[0].0, Method::HEAD);
    }

    #[tokio::test]
    async fn keeps_the_encoded_path_and_the_query() {
        let (host, received) = media_server().await;
        let base = proxy_to(runtime_for(&host, "paul", "s3cret")).await;
        let target = "/films/Am%C3%A9lie%20%282001%29%20%23%3F.mkv?t=1&name=a%26b";

        build_client().get(format!("{base}{target}")).send().await.unwrap();

        assert_eq!(received.lock().unwrap()[0].1, target);
    }

    #[tokio::test]
    async fn relays_server_errors() {
        let (host, _) = media_server().await;
        let base = proxy_to(runtime_for(&host, "paul", "s3cret")).await;

        let response = build_client().get(format!("{base}/missing.mkv")).send().await.unwrap();

        assert_eq!(response.status(), StatusCode::NOT_FOUND);
    }

    #[tokio::test]
    async fn an_unreachable_server_is_a_bad_gateway() {
        let closed = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).unwrap().local_addr().unwrap();
        let base = proxy_to(runtime_for(&closed.to_string(), "paul", "s3cret")).await;

        let response = build_client().get(format!("{base}/film.mkv")).send().await.unwrap();

        assert_eq!(response.status(), StatusCode::BAD_GATEWAY);
    }

    #[tokio::test]
    async fn the_started_proxy_guards_the_token_and_only_speaks_https() {
        let (host, received) = media_server().await;
        let proxy = start(build_client(), runtime_for(&host, "paul", "s3cret")).unwrap();
        let client = build_client();
        let url = proxy.local_url("/film.mkv");

        let post = client.post(&url).send().await.unwrap();
        assert_eq!(post.status(), StatusCode::METHOD_NOT_ALLOWED);
        let forged = url.replace(&proxy.token, &"0".repeat(32));
        assert_eq!(client.get(forged).send().await.unwrap().status(), StatusCode::NOT_FOUND);
        // The fake server has no TLS, so nothing may reach it, credentials included.
        assert_eq!(client.get(&url).send().await.unwrap().status(), StatusCode::BAD_GATEWAY);
        assert!(received.lock().unwrap().is_empty());
    }

    #[test]
    fn strips_valid_token_only() {
        assert_eq!(strip_token("/abc/paul/film.mkv", "abc"), Some("/paul/film.mkv"));
        assert_eq!(strip_token("/abcd/paul/film.mkv", "abc"), None);
        assert_eq!(strip_token("/other/paul/film.mkv", "abc"), None);
        assert_eq!(strip_token("/abc", "abc"), None);
    }
}
