//! Application errors mapped into axum HTTP responses.

use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde_json::json;

#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("not found: {0}")]
    NotFound(String),

    #[error("bad request: {0}")]
    BadRequest(String),

    #[error("unauthorized")]
    Unauthorized,

    #[error("forbidden")]
    Forbidden,

    /// Upstream provider rate limit (P0-4 / P1-4).
    #[error("rate limited")]
    RateLimited,

    /// Dependency missing or temporarily down (e.g. LLM unconfigured → 503).
    #[error("service unavailable: {0}")]
    ServiceUnavailable(String),

    /// Upstream auth/5xx misconfiguration — not the caller's JWT (P1-4).
    #[error("bad gateway: {0}")]
    BadGateway(String),

    /// Internal failure — logged in full; clients only see a generic message.
    #[error("internal error: {0}")]
    Internal(String),
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        let (status, client_message) = match &self {
            AppError::NotFound(msg) => (StatusCode::NOT_FOUND, msg.as_str()),
            AppError::BadRequest(msg) => (StatusCode::BAD_REQUEST, msg.as_str()),
            AppError::Unauthorized => (StatusCode::UNAUTHORIZED, "unauthorized"),
            AppError::Forbidden => (StatusCode::FORBIDDEN, "forbidden"),
            AppError::RateLimited => (StatusCode::TOO_MANY_REQUESTS, "rate limited"),
            AppError::ServiceUnavailable(msg) => (StatusCode::SERVICE_UNAVAILABLE, msg.as_str()),
            AppError::BadGateway(_) => {
                tracing::error!(error = %self, "upstream failure");
                (StatusCode::BAD_GATEWAY, "upstream error")
            }
            AppError::Internal(msg) => {
                tracing::error!(error = %msg, "internal server error");
                (StatusCode::INTERNAL_SERVER_ERROR, "internal server error")
            }
        };

        (status, Json(json!({ "error": client_message }))).into_response()
    }
}

impl From<anyhow::Error> for AppError {
    fn from(err: anyhow::Error) -> Self {
        AppError::Internal(format!("{err:#}"))
    }
}
