//! Router assembly — middleware layers + route table.

use crate::handlers;
use crate::middleware;
use crate::AppState;
use axum::extract::Request;
use axum::http::{header, HeaderValue, Method};
use axum::middleware::{from_fn, from_fn_with_state, Next};
use axum::response::Response;
use axum::routing::{get, post};
use axum::Router;
use tower_http::cors::{AllowOrigin, CorsLayer};
use tower_http::trace::TraceLayer;

/// Build the application router with shared state and cross-cutting layers.
///
/// Layer order (outer → inner on the request path):
/// `request-id` → `TraceLayer` → `CORS` → routes.
/// Request-id runs first so TraceLayer and CORS/preflight responses see a validated ID.
pub fn build_router(state: AppState) -> Router {
    let cors = cors_layer(&state.config.cors_origins);

    let protected = Router::new()
        .route("/health/ready", get(handlers::health_ready))
        .route("/api/profiles/me", get(handlers::profile_me))
        .route(
            "/api/horses",
            get(handlers::list_horses).post(handlers::create_horse),
        )
        .route("/api/chat", post(handlers::chat))
        .route_layer(from_fn_with_state(
            state.config.supabase_jwt_secret.expose().to_owned(),
            auth_layer,
        ));

    Router::new()
        .route("/health", get(handlers::health))
        .merge(protected)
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
        // Outermost: validate/generate request-id before TraceLayer and CORS.
        .layer(from_fn(middleware::attach_request_id))
        .with_state(state)
}

/// Bridge: state is the JWT secret string for [`middleware::require_auth`].
async fn auth_layer(
    axum::extract::State(jwt_secret): axum::extract::State<String>,
    req: Request,
    next: Next,
) -> Result<Response, crate::AppError> {
    middleware::require_auth(jwt_secret, req, next).await
}

fn cors_layer(origins: &[String]) -> CorsLayer {
    // Origins are validated at config load; fail loudly if any still cannot parse.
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
        .allow_methods([
            Method::GET,
            Method::POST,
            Method::PUT,
            Method::PATCH,
            Method::DELETE,
            Method::OPTIONS,
        ])
        .allow_headers([
            header::AUTHORIZATION,
            header::CONTENT_TYPE,
            header::ACCEPT,
            header::HeaderName::from_static("x-request-id"),
        ])
        .allow_credentials(true)
}
