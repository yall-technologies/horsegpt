//! HTTP handlers — keep thin; call repositories / services.

mod chat;
mod horses;
mod profiles;

pub use chat::chat;
pub use horses::{create_horse, list_horses};
pub use profiles::profile_me;

use crate::middleware::AuthUser;
use crate::AppError;
use crate::AppState;
use axum::extract::State;
use axum::http::StatusCode;
use axum::Json;
use serde_json::{json, Value};

/// Public liveness probe — no env/config disclosure for anonymous callers.
pub async fn health() -> Json<Value> {
    Json(json!({
        "status": "ok",
        "service": "horsegpt-api",
        "version": env!("CARGO_PKG_VERSION"),
    }))
}

/// Authenticated readiness probe — config presence + optional Supabase ping.
pub async fn health_ready(
    State(state): State<AppState>,
    _auth: AuthUser,
) -> Result<(StatusCode, Json<Value>), AppError> {
    let (ollama_primary, ollama_secondary) = state.config.ollama_key_status();

    let (supabase_reachable, supabase_error) = if state.db.is_configured() {
        match state.db.ping().await {
            Ok(()) => (Some(true), None),
            Err(e) => {
                tracing::warn!(error = %e, "readiness supabase ping failed");
                (Some(false), Some(e))
            }
        }
    } else {
        (None, None)
    };

    let ready = match supabase_reachable {
        Some(false) => false,
        _ => true,
    };

    let body = json!({
        "status": if ready { "ok" } else { "degraded" },
        "service": "horsegpt-api",
        "version": env!("CARGO_PKG_VERSION"),
        "env": state.config.env.as_str(),
        "supabase_configured": state.db.is_configured(),
        "supabase_reachable": supabase_reachable,
        "supabase_error": supabase_error,
        "ollama_configured": state.config.ollama_configured(),
        "ollama_primary_key_set": ollama_primary,
        "ollama_secondary_key_set": ollama_secondary,
    });

    let status = if ready {
        StatusCode::OK
    } else {
        StatusCode::SERVICE_UNAVAILABLE
    };

    Ok((status, Json(body)))
}
