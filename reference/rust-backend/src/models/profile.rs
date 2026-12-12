//! Identity-graph node (`public.profiles`).

use super::{ProfileKind, ProfileStatus};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Profile {
    pub id: Uuid,
    pub kind: ProfileKind,
    pub status: ProfileStatus,
    pub slug: String,
    pub display_name: String,
    #[serde(default)]
    pub owner_org_id: Option<Uuid>,
    #[serde(default)]
    pub claimed_by: Option<Uuid>,
    #[serde(default)]
    pub auth_user_id: Option<Uuid>,
    #[serde(default)]
    pub vertical: Option<String>,
    #[serde(default)]
    pub facts: Value,
    #[serde(default)]
    pub created_from: Option<String>,
    #[serde(default)]
    pub created_at: Option<DateTime<Utc>>,
    #[serde(default)]
    pub updated_at: Option<DateTime<Utc>>,
}
