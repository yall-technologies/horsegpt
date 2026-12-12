//! Chat endpoint (Ollama Cloud) — P0-4 abuse surface + P1-3 persistence.

use crate::middleware::AuthUser;
use crate::models::ChatTier;
use crate::services::{ChatService, ChatTurnRequest};
use crate::AppError;
use crate::AppState;
use axum::extract::State;
use axum::Json;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

pub const MAX_CHAT_MESSAGE_CHARS: usize = 8 * 1024;

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ChatRequest {
    pub message: String,
    #[serde(default)]
    pub tier: ChatTier,
    #[serde(default)]
    pub conversation_id: Option<Uuid>,
    /// Required for persistent chat (writer membership checked server-side).
    pub org_id: Uuid,
}

#[derive(Debug, Serialize)]
pub struct ChatResponse {
    pub content: String,
    pub model: String,
    pub conversation_id: Uuid,
}

pub async fn chat(
    State(state): State<AppState>,
    auth: AuthUser,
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

    let llm = state
        .llm
        .as_ref()
        .ok_or_else(|| AppError::ServiceUnavailable("LLM not configured".into()))?;

    let svc = ChatService {
        orgs: &state.orgs,
        conversations: &state.conversations,
        llm,
    };

    let result = svc
        .turn(
            &auth,
            ChatTurnRequest {
                message: message.to_owned(),
                tier: body.tier,
                org_id: body.org_id,
                conversation_id: body.conversation_id,
            },
        )
        .await?;

    Ok(Json(ChatResponse {
        content: result.content,
        model: result.model,
        conversation_id: result.conversation_id,
    }))
}
