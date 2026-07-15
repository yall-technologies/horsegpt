//! Chat endpoint (Ollama Cloud).

use crate::middleware::AuthUser;
use crate::services::{ApiKeySlot, ModelTier};
use crate::AppError;
use crate::AppState;
use axum::extract::State;
use axum::Json;
use serde::{Deserialize, Serialize};

#[derive(Debug, Deserialize)]
pub struct ChatRequest {
    pub message: String,
    /// Optional explicit model id (overrides fast/deep defaults).
    #[serde(default)]
    pub model: Option<String>,
    /// `"fast"` (default) or `"deep"`.
    #[serde(default)]
    pub tier: Option<String>,
    /// `"primary"` (default) or `"secondary"`.
    #[serde(default)]
    pub key: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct ChatResponse {
    pub content: String,
    pub model: String,
}

/// `POST /api/chat` — auth required; forwards to Ollama Cloud.
pub async fn chat(
    State(state): State<AppState>,
    _auth: AuthUser,
    Json(body): Json<ChatRequest>,
) -> Result<Json<ChatResponse>, AppError> {
    let llm = state
        .llm
        .as_ref()
        .ok_or_else(|| AppError::Internal("LLM not configured (set OLLAMA_CLOUD_API_KEY)".into()))?;

    let tier = match body.tier.as_deref().map(str::trim).unwrap_or("fast") {
        "deep" => ModelTier::Deep,
        "fast" | "" => ModelTier::Fast,
        other => {
            return Err(AppError::BadRequest(format!(
                "tier must be 'fast' or 'deep', got '{other}'"
            )))
        }
    };

    let key_slot = match body.key.as_deref().map(str::trim).unwrap_or("primary") {
        "secondary" | "2" => ApiKeySlot::Secondary,
        "primary" | "1" | "" => ApiKeySlot::Primary,
        other => {
            return Err(AppError::BadRequest(format!(
                "key must be 'primary' or 'secondary', got '{other}'"
            )))
        }
    };

    let result = llm
        .chat(body.message.trim(), body.model.as_deref(), tier, key_slot)
        .await?;

    Ok(Json(ChatResponse {
        content: result.content,
        model: result.model,
    }))
}
