//! Chat endpoint (Ollama Cloud) — P0-4 abuse surface locked down.

use crate::middleware::AuthUser;
use crate::models::ChatTier;
use crate::services::{ApiKeySlot, ModelTier};
use crate::AppError;
use crate::AppState;
use axum::extract::State;
use axum::Json;
use serde::{Deserialize, Serialize};

/// Max user message length (chars). P0-4.
pub const MAX_CHAT_MESSAGE_CHARS: usize = 8 * 1024;

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ChatRequest {
    pub message: String,
    /// `"fast"` (default) or `"deep"` — server maps to allow-listed models only.
    #[serde(default)]
    pub tier: ChatTier,
    /// Optional conversation id (persistence lands in P1-3).
    #[serde(default)]
    pub conversation_id: Option<uuid::Uuid>,
    /// Optional org — validated against membership in P1-2/P1-3.
    #[serde(default)]
    pub org_id: Option<uuid::Uuid>,
}

#[derive(Debug, Serialize)]
pub struct ChatResponse {
    pub content: String,
    pub model: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub conversation_id: Option<uuid::Uuid>,
}

/// `POST /api/chat` — auth required; tier-only model selection; server key policy.
pub async fn chat(
    State(state): State<AppState>,
    _auth: AuthUser,
    Json(body): Json<ChatRequest>,
) -> Result<Json<ChatResponse>, AppError> {
    let message = body.message.trim();
    if message.is_empty() {
        return Err(AppError::BadRequest("message must not be empty".into()));
    }
    if message.chars().count() > MAX_CHAT_MESSAGE_CHARS {
        return Err(AppError::BadRequest(format!(
            "message must be <= {MAX_CHAT_MESSAGE_CHARS} characters"
        )));
    }

    let llm = state.llm.as_ref().ok_or_else(|| {
        AppError::ServiceUnavailable("LLM not configured".into())
    })?;

    let tier = match body.tier {
        ChatTier::Fast => ModelTier::Fast,
        ChatTier::Deep => ModelTier::Deep,
    };

    // Server chooses key slot — never client (P0-4).
    let result = llm.chat(message, None, tier, ApiKeySlot::Primary).await?;

    Ok(Json(ChatResponse {
        content: result.content,
        model: result.model,
        conversation_id: body.conversation_id,
    }))
}
