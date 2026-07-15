//! `public.horses` via PostgREST (RLS with caller JWT).

use super::columns::HORSE_SELECT;
use super::rest::RestClient;
use crate::error::AppError;
use crate::models::{Horse, HorseSex, Visibility};
use crate::util::PageParams;
use chrono::NaiveDate;
use serde::Serialize;
use serde_json::Value;
use uuid::Uuid;

#[derive(Clone)]
pub struct HorseRepository {
    rest: RestClient,
}

#[derive(Debug, Clone, Serialize)]
pub struct NewHorse {
    pub org_id: Uuid,
    pub name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub profile_id: Option<Uuid>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub breed: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sex: Option<HorseSex>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub color: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub foal_date: Option<NaiveDate>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub registration_number: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub registration_body: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub discipline: Option<Vec<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub main_role: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub current_location: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub visibility: Option<Visibility>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub facts: Option<Value>,
}

impl HorseRepository {
    pub fn new(rest: RestClient) -> Self {
        Self { rest }
    }

    pub async fn get_by_id(
        &self,
        access_token: &str,
        id: Uuid,
    ) -> Result<Option<Horse>, AppError> {
        let rows: Vec<Horse> = self
            .rest
            .get(
                "horses",
                &[("id", &format!("eq.{id}")), ("select", HORSE_SELECT)],
                access_token,
            )
            .await?;
        Ok(rows.into_iter().next())
    }

    pub async fn list_by_org(
        &self,
        access_token: &str,
        org_id: Uuid,
        page: PageParams,
    ) -> Result<Vec<Horse>, AppError> {
        let limit = page.limit_str();
        let offset = page.offset_str();
        self.rest
            .get(
                "horses",
                &[
                    ("org_id", &format!("eq.{org_id}")),
                    ("select", HORSE_SELECT),
                    ("order", "created_at.desc,id.desc"),
                    ("limit", &limit),
                    ("offset", &offset),
                ],
                access_token,
            )
            .await
    }

    /// List horses across many orgs (`org_id=in.(...)`) — P1-2 default path.
    pub async fn list_by_orgs(
        &self,
        access_token: &str,
        org_ids: &[Uuid],
        page: PageParams,
    ) -> Result<Vec<Horse>, AppError> {
        if org_ids.is_empty() {
            return Ok(vec![]);
        }
        let in_list = org_ids
            .iter()
            .map(|id| id.to_string())
            .collect::<Vec<_>>()
            .join(",");
        let limit = page.limit_str();
        let offset = page.offset_str();
        self.rest
            .get(
                "horses",
                &[
                    ("org_id", &format!("in.({in_list})")),
                    ("select", HORSE_SELECT),
                    ("order", "created_at.desc,id.desc"),
                    ("limit", &limit),
                    ("offset", &offset),
                ],
                access_token,
            )
            .await
    }

    pub async fn create(&self, access_token: &str, new: &NewHorse) -> Result<Horse, AppError> {
        let rows: Vec<Horse> = self
            .rest
            .post_returning("horses", new, access_token)
            .await?;
        rows.into_iter()
            .next()
            .ok_or_else(|| AppError::Internal("horse create returned empty".into()))
    }
}
