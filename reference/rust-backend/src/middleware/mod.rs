//! Cross-cutting HTTP middleware.

mod auth;
mod rate_limit;

pub use auth::{require_auth, verify_token, AuthUser};
pub use rate_limit::{enforce_chat_rate_limit, ChatRateLimit};

use axum::extract::Request;
use axum::http::{HeaderName, HeaderValue};
use axum::middleware::Next;
use axum::response::Response;
use tracing::Instrument;
use uuid::Uuid;

static REQUEST_ID: HeaderName = HeaderName::from_static("x-request-id");

/// Max accepted length for an incoming `x-request-id` (canonical UUID string).
const MAX_REQUEST_ID_LEN: usize = 36;

/// Attach (or regenerate) an `x-request-id`, record it on the tracing span, and echo it
/// on the response. Incoming values must be a valid UUID; anything else is discarded.
pub async fn attach_request_id(mut req: Request, next: Next) -> Response {
    let id = resolve_request_id(req.headers().get(&REQUEST_ID));

    if let Ok(value) = HeaderValue::from_str(&id) {
        req.headers_mut().insert(REQUEST_ID.clone(), value);
    }

    let span = tracing::info_span!("request", request_id = %id);
    let mut res = next.run(req).instrument(span).await;

    if let Ok(value) = HeaderValue::from_str(&id) {
        res.headers_mut().insert(REQUEST_ID.clone(), value);
    }
    res
}

fn resolve_request_id(header: Option<&HeaderValue>) -> String {
    let Some(raw) = header.and_then(|v| v.to_str().ok()) else {
        return Uuid::new_v4().to_string();
    };

    let trimmed = raw.trim();
    if trimmed.len() > MAX_REQUEST_ID_LEN || trimmed.is_empty() {
        return Uuid::new_v4().to_string();
    }

    // Reject non-UUID attacker-controlled strings (log injection, oversized noise, etc.).
    match Uuid::parse_str(trimmed) {
        Ok(uuid) => uuid.to_string(),
        Err(_) => Uuid::new_v4().to_string(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn regenerates_invalid_request_id() {
        let bad = HeaderValue::from_static("not-a-uuid; DROP TABLE");
        let id = resolve_request_id(Some(&bad));
        assert!(Uuid::parse_str(&id).is_ok());
        assert_ne!(id, "not-a-uuid; DROP TABLE");
    }

    #[test]
    fn accepts_valid_uuid() {
        let good = HeaderValue::from_static("550e8400-e29b-41d4-a716-446655440000");
        let id = resolve_request_id(Some(&good));
        assert_eq!(id, "550e8400-e29b-41d4-a716-446655440000");
    }

    #[test]
    fn rejects_oversized() {
        let long = "a".repeat(200);
        let bad = HeaderValue::from_str(&long).unwrap();
        let id = resolve_request_id(Some(&bad));
        assert!(Uuid::parse_str(&id).is_ok());
        assert_ne!(id, long);
    }
}
