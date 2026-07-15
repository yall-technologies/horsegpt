//! Horse vertical record (`public.horses`).

use super::{HorseSex, Visibility};
use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Horse {
    pub id: Uuid,
    pub org_id: Uuid,
    #[serde(default)]
    pub profile_id: Option<Uuid>,
    pub name: String,
    #[serde(default)]
    pub breed: Option<String>,
    #[serde(default)]
    pub sex: Option<HorseSex>,
    #[serde(default)]
    pub color: Option<String>,
    #[serde(default)]
    pub foal_date: Option<NaiveDate>,
    #[serde(default)]
    pub registration_number: Option<String>,
    #[serde(default)]
    pub registration_body: Option<String>,
    #[serde(default)]
    pub discipline: Option<Vec<String>>,
    #[serde(default)]
    pub main_role: Option<String>,
    #[serde(default)]
    pub notes: Option<String>,
    #[serde(default)]
    pub current_location: Option<String>,
    #[serde(default)]
    pub visibility: Visibility,
    #[serde(default)]
    pub facts: Value,
    #[serde(default)]
    pub created_at: Option<DateTime<Utc>>,
    #[serde(default)]
    pub updated_at: Option<DateTime<Utc>>,
}
