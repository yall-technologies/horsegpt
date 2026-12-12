//! Pedigree / ownership edges (`public.horse_relationships`).

use super::Visibility;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HorseRelationship {
    pub id: Uuid,
    pub org_id: Uuid,
    pub from_horse_id: Uuid,
    pub to_horse_id: Uuid,
    pub relationship_type: String,
    #[serde(default)]
    pub provenance: Value,
    #[serde(default)]
    pub visibility: Visibility,
    #[serde(default)]
    pub created_at: Option<DateTime<Utc>>,
}
