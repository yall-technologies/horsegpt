//! Conversations / messages via PostgREST (P1-3).

use super::columns::{CONVERSATION_SELECT, MESSAGE_SELECT};
use super::rest::RestClient;
use crate::error::AppError;
use crate::models::{Conversation, Message, MessageRole};
use crate::util::PageParams;
use serde::Serialize;
use serde_json::{json, Value};
use uuid::Uuid;

#[derive(Clone)]
pub struct ConversationRepository {
    rest: RestClient,
}

#[derive(Debug, Serialize)]
pub struct NewConversation {
    pub org_id: Uuid,
    pub user_id: Uuid,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub profile_scope_id: Option<Uuid>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub title: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct NewMessage {
    pub org_id: Uuid,
    pub conversation_id: Uuid,
    pub role: MessageRole,
    pub content: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub token_usage: Option<Value>,
}

impl ConversationRepository {
    pub fn new(rest: RestClient) -> Self {
        Self { rest }
    }

    pub async fn create(
        &self,
        access_token: &str,
        new: &NewConversation,
    ) -> Result<Conversation, AppError> {
        let rows: Vec<Conversation> = self
            .rest
            .post_returning("conversations", new, access_token)
            .await?;
        rows.into_iter()
            .next()
            .ok_or_else(|| AppError::Internal("conversation create empty".into()))
    }

    pub async fn get_for_user(
        &self,
        access_token: &str,
        conversation_id: Uuid,
        user_id: Uuid,
    ) -> Result<Option<Conversation>, AppError> {
        let rows: Vec<Conversation> = self
            .rest
            .get(
                "conversations",
                &[
                    ("id", &format!("eq.{conversation_id}")),
                    ("user_id", &format!("eq.{user_id}")),
                    ("select", CONVERSATION_SELECT),
                ],
                access_token,
            )
            .await?;
        Ok(rows.into_iter().next())
    }

    pub async fn list_for_user(
        &self,
        access_token: &str,
        user_id: Uuid,
        page: PageParams,
    ) -> Result<Vec<Conversation>, AppError> {
        let limit = page.limit_str();
        let offset = page.offset_str();
        self.rest
            .get(
                "conversations",
                &[
                    ("user_id", &format!("eq.{user_id}")),
                    ("select", CONVERSATION_SELECT),
                    ("order", "updated_at.desc,id.desc"),
                    ("limit", &limit),
                    ("offset", &offset),
                ],
                access_token,
            )
            .await
    }

    pub async fn list_messages(
        &self,
        access_token: &str,
        conversation_id: Uuid,
        page: PageParams,
    ) -> Result<Vec<Message>, AppError> {
        let limit = page.limit_str();
        let offset = page.offset_str();
        self.rest
            .get(
                "messages",
                &[
                    ("conversation_id", &format!("eq.{conversation_id}")),
                    ("select", MESSAGE_SELECT),
                    ("order", "created_at.asc,id.asc"),
                    ("limit", &limit),
                    ("offset", &offset),
                ],
                access_token,
            )
            .await
    }

    /// Recent messages for LLM context window (newest-last after reverse).
    pub async fn recent_messages(
        &self,
        access_token: &str,
        conversation_id: Uuid,
        limit: u32,
    ) -> Result<Vec<Message>, AppError> {
        let page = PageParams {
            limit,
            offset: 0,
        };
        let mut msgs = self
            .list_messages(access_token, conversation_id, page)
            .await?;
        // list is ascending; for “last N” with offset 0 we get oldest first —
        // when limited we want trailing turns: fetch desc then reverse.
        if msgs.len() as u32 == limit {
            // Prefer desc window when at cap — re-fetch.
            let limit_s = limit.to_string();
            msgs = self
                .rest
                .get(
                    "messages",
                    &[
                        ("conversation_id", &format!("eq.{conversation_id}")),
                        ("select", MESSAGE_SELECT),
                        ("order", "created_at.desc,id.desc"),
                        ("limit", &limit_s),
                    ],
                    access_token,
                )
                .await?;
            msgs.reverse();
        }
        Ok(msgs)
    }

    pub async fn append_message(
        &self,
        access_token: &str,
        new: &NewMessage,
    ) -> Result<Message, AppError> {
        let rows: Vec<Message> = self
            .rest
            .post_returning("messages", new, access_token)
            .await?;
        rows.into_iter()
            .next()
            .ok_or_else(|| AppError::Internal("message create empty".into()))
    }

    pub fn token_usage_stub(model: &str) -> Value {
        json!({ "model": model })
    }
}
