//! HTTP handlers — keep thin; call repositories / services.

mod chat;
mod horses;
mod profiles;

pub use chat::chat;
pub use horses::{create_horse, list_horses};
pub use profiles::profile_me;

use crate::AppState;
use axum::extract::State;
use axum::Json;
use serde_json::{json, Value};

/// Liveness probe for load balancers and local smoke checks.
pub async fn health(State(state): State<AppState>) -> Json<Value> {
    let (ollama_primary, ollama_secondary) = state.config.ollama_key_status();
    Json(json!({
        "status": "ok",
        "service": "horsegpt-api",
        "env": state.config.env.as_str(),
        "supabase_configured": state.db.is_configured(),
        "ollama_configured": state.config.ollama_configured(),
        "ollama_primary_key_set": ollama_primary,
        "ollama_secondary_key_set": ollama_secondary,
    }))
}
