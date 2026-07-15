//! Chat orchestration — membership + persistence + LLM (P1-3).

use crate::error::AppError;
use crate::middleware::AuthUser;
use crate::models::{ChatTier, MessageRole};
use crate::repositories::{
    ConversationRepository, NewConversation, NewMessage, OrgRepository,
};
use crate::services::membership::ensure_writer;
use crate::services::{ApiKeySlot, ChatResult, LlmService, ModelTier};
use uuid::Uuid;

const CONTEXT_MESSAGE_LIMIT: u32 = 20;
const DEFAULT_SYSTEM: &str =
    "You are HorseGPT, a practical assistant for equine and agricultural questions. \
     Be concise, accurate, and note uncertainty. Not a substitute for a veterinarian.";

pub struct ChatService<'a> {
    pub orgs: &'a OrgRepository,
    pub conversations: &'a ConversationRepository,
    pub llm: &'a LlmService,
}

pub struct ChatTurnRequest {
    pub message: String,
    pub tier: ChatTier,
    pub org_id: Uuid,
    pub conversation_id: Option<Uuid>,
}

pub struct ChatTurnResult {
    pub content: String,
    pub model: String,
    pub conversation_id: Uuid,
}

impl ChatService<'_> {
    pub async fn turn(
        &self,
        auth: &AuthUser,
        req: ChatTurnRequest,
    ) -> Result<ChatTurnResult, AppError> {
        ensure_writer(self.orgs, &auth.access_token, auth.user_id, req.org_id).await?;

        let conversation_id = self.resolve_conversation(auth, &req).await?;

        let history = self
            .conversations
            .recent_messages(&auth.access_token, conversation_id, CONTEXT_MESSAGE_LIMIT)
            .await?;

        self.conversations
            .append_message(
                &auth.access_token,
                &NewMessage {
                    org_id: req.org_id,
                    conversation_id,
                    role: MessageRole::User,
                    content: req.message.clone(),
                    token_usage: None,
                },
            )
            .await?;

        let mut prompt: Vec<(String, String)> = vec![("system".into(), DEFAULT_SYSTEM.into())];
        for m in &history {
            let role = match m.role {
                MessageRole::User => "user",
                MessageRole::Assistant => "assistant",
                MessageRole::System => "system",
                MessageRole::Tool => "assistant",
            };
            prompt.push((role.into(), m.content.clone()));
        }
        prompt.push(("user".into(), req.message.clone()));

        let refs: Vec<(&str, &str)> = prompt
            .iter()
            .map(|(r, c)| (r.as_str(), c.as_str()))
            .collect();

        let tier = match req.tier {
            ChatTier::Fast => ModelTier::Fast,
            ChatTier::Deep => ModelTier::Deep,
        };

        let ChatResult { content, model } = self
            .llm
            .chat_messages(&refs, None, tier, ApiKeySlot::Primary)
            .await?;

        self.conversations
            .append_message(
                &auth.access_token,
                &NewMessage {
                    org_id: req.org_id,
                    conversation_id,
                    role: MessageRole::Assistant,
                    content: content.clone(),
                    token_usage: Some(ConversationRepository::token_usage_stub(&model)),
                },
            )
            .await?;

        Ok(ChatTurnResult {
            content,
            model,
            conversation_id,
        })
    }

    async fn resolve_conversation(
        &self,
        auth: &AuthUser,
        req: &ChatTurnRequest,
    ) -> Result<Uuid, AppError> {
        match req.conversation_id {
            Some(id) => {
                let c = self
                    .conversations
                    .get_for_user(&auth.access_token, id, auth.user_id)
                    .await?
                    .ok_or_else(|| AppError::NotFound("conversation not found".into()))?;
                if c.org_id != req.org_id {
                    return Err(AppError::Forbidden);
                }
                Ok(id)
            }
            None => {
                let created = self
                    .conversations
                    .create(
                        &auth.access_token,
                        &NewConversation {
                            org_id: req.org_id,
                            user_id: auth.user_id,
                            profile_scope_id: None,
                            title: Some(truncate_title(&req.message)),
                        },
                    )
                    .await?;
                Ok(created.id)
            }
        }
    }
}

fn truncate_title(message: &str) -> String {
    let t = message.trim();
    if t.chars().count() <= 80 {
        t.to_owned()
    } else {
        format!("{}…", t.chars().take(80).collect::<String>())
    }
}
