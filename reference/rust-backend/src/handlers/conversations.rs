//! Conversation list / messages (P1-3).

use crate::middleware::AuthUser;
use crate::models::{Conversation, Message};
use crate::util::PageParams;
use crate::AppError;
use crate::AppState;
use axum::extract::{Path, Query, State};
use axum::Json;
use serde::Deserialize;
use uuid::Uuid;

#[derive(Debug, Deserialize)]
pub struct ListQuery {
    #[serde(flatten)]
    pub page: PageParams,
}

pub async fn list_conversations(
    State(state): State<AppState>,
    auth: AuthUser,
    Query(query): Query<ListQuery>,
) -> Result<Json<Vec<Conversation>>, AppError> {
    let page = query.page.validated()?;
    let rows = state
        .conversations
        .list_for_user(&auth.access_token, auth.user_id, page)
        .await?;
    Ok(Json(rows))
}

pub async fn list_messages(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
    Query(query): Query<ListQuery>,
) -> Result<Json<Vec<Message>>, AppError> {
    let page = query.page.validated()?;
    state
        .conversations
        .get_for_user(&auth.access_token, id, auth.user_id)
        .await?
        .ok_or_else(|| AppError::NotFound("conversation not found".into()))?;
    let rows = state
        .conversations
        .list_messages(&auth.access_token, id, page)
        .await?;
    Ok(Json(rows))
}
