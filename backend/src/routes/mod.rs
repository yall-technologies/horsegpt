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
pub fn build_router(state: AppState) -> Router {
    let cors = cors_layer(&state.config.cors_origins);

    let protected = Router::new()
        .route("/api/profiles/me", get(handlers::profile_me))
        .route(
            "/api/horses",
            get(handlers::list_horses).post(handlers::create_horse),
        )
        .route("/api/chat", post(handlers::chat))
        .route_layer(from_fn_with_state(
            state.config.supabase_jwt_secret.clone(),
            auth_layer,
        ));

    Router::new()
        .route("/health", get(handlers::health))
        .merge(protected)
        .layer(from_fn(middleware::attach_request_id))
        .layer(cors)
        .layer(TraceLayer::new_for_http())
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
    let allowed: Vec<HeaderValue> = origins
        .iter()
        .filter_map(|origin| origin.parse::<HeaderValue>().ok())
        .collect();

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
