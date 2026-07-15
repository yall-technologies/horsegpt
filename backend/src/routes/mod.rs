//! Router assembly — middleware layers + route table.

use crate::handlers;
use crate::middleware::{self, ChatRateLimit};
use crate::AppState;
use axum::extract::{DefaultBodyLimit, Request};
use axum::http::{header, HeaderValue, Method};
use axum::middleware::{from_fn, from_fn_with_state, Next};
use axum::response::Response;
use axum::routing::{get, post};
use axum::Router;
use tower_http::cors::{AllowOrigin, CorsLayer};
use tower_http::trace::TraceLayer;

/// Chat JSON body hard cap (P0-4) — message itself capped at 8KB chars in handler.
const CHAT_BODY_LIMIT: usize = 16 * 1024;

/// Build the application router with shared state and cross-cutting layers.
///
/// Layer order (outer → inner on the request path):
/// `request-id` → `TraceLayer` → `CORS` → routes.
pub fn build_router(state: AppState) -> Router {
    let cors = cors_layer(&state.config.cors_origins);
    let jwt_secret = state.config.supabase_jwt_secret.expose().to_owned();
    let chat_limit = state.chat_rate_limit.clone();

    let chat = Router::new()
        .route("/api/chat", post(handlers::chat))
        .layer(DefaultBodyLimit::max(CHAT_BODY_LIMIT))
        .route_layer(from_fn_with_state(
            chat_limit,
            middleware::enforce_chat_rate_limit,
        ))
        .route_layer(from_fn_with_state(jwt_secret.clone(), auth_layer));

    let protected = Router::new()
        .route("/health/ready", get(handlers::health_ready))
        .route("/api/profiles/me", get(handlers::profile_me))
        .route(
            "/api/horses",
            get(handlers::list_horses).post(handlers::create_horse),
        )
        .route_layer(from_fn_with_state(jwt_secret, auth_layer));

    Router::new()
        .route("/health", get(handlers::health))
        .merge(protected)
        .merge(chat)
        .layer(cors)
        .layer(
            TraceLayer::new_for_http().make_span_with(|req: &Request<_>| {
                let request_id = req
                    .headers()
                    .get("x-request-id")
                    .and_then(|v| v.to_str().ok())
                    .unwrap_or("-");
                tracing::info_span!(
                    "http_request",
                    method = %req.method(),
                    uri = %req.uri(),
                    request_id = %request_id,
                )
            }),
        )
        .layer(from_fn(middleware::attach_request_id))
        .with_state(state)
}

async fn auth_layer(
    axum::extract::State(jwt_secret): axum::extract::State<String>,
    req: Request,
    next: Next,
) -> Result<Response, crate::AppError> {
    middleware::require_auth(jwt_secret, req, next).await
}

fn cors_layer(origins: &[String]) -> CorsLayer {
    let allowed: Vec<HeaderValue> = origins
        .iter()
        .map(|origin| {
            origin.parse::<HeaderValue>().unwrap_or_else(|e| {
                panic!("invalid CORS origin after config validation `{origin}`: {e}")
            })
        })
        .collect();

    if allowed.is_empty() {
        tracing::error!(
            "CORS AllowOrigin list is empty at router build — cross-origin requests will fail"
        );
    }

    CorsLayer::new()
        .allow_origin(AllowOrigin::list(allowed))
        .allow_methods([Method::GET, Method::POST, Method::OPTIONS])
        .allow_headers([
            header::AUTHORIZATION,
            header::CONTENT_TYPE,
            header::ACCEPT,
            header::HeaderName::from_static("x-request-id"),
        ])
        .allow_credentials(true)
}

// Silence unused if ChatRateLimit only used via AppState in some builds.
#[allow(dead_code)]
fn _chat_rate_limit_type(_: ChatRateLimit) {}
