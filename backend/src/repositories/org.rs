//! `public.orgs` / `public.org_members` via PostgREST + `create_org` RPC (P0-1 / P1-2).

use super::columns::{ORG_MEMBER_SELECT, ORG_SELECT};
use super::rest::RestClient;
use crate::error::AppError;
use crate::models::OrgRole;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Org {
    pub id: Uuid,
    pub name: String,
    #[serde(default)]
    pub created_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OrgMembership {
    pub org_id: Uuid,
    pub user_id: Uuid,
    pub role: OrgRole,
    #[serde(default)]
    pub created_at: Option<DateTime<Utc>>,
}

#[derive(Clone)]
pub struct OrgRepository {
    rest: RestClient,
}

impl OrgRepository {
    pub fn new(rest: RestClient) -> Self {
        Self { rest }
    }

    pub async fn memberships_for_user(
        &self,
        access_token: &str,
        user_id: Uuid,
    ) -> Result<Vec<OrgMembership>, AppError> {
        self.rest
            .get(
                "org_members",
                &[
                    ("user_id", &format!("eq.{user_id}")),
                    ("select", ORG_MEMBER_SELECT),
                    ("order", "created_at.asc"),
                ],
                access_token,
            )
            .await
    }

    pub async fn membership_for_org(
        &self,
        access_token: &str,
        user_id: Uuid,
        org_id: Uuid,
    ) -> Result<Option<OrgMembership>, AppError> {
        let rows: Vec<OrgMembership> = self
            .rest
            .get(
                "org_members",
                &[
                    ("user_id", &format!("eq.{user_id}")),
                    ("org_id", &format!("eq.{org_id}")),
                    ("select", ORG_MEMBER_SELECT),
                ],
                access_token,
            )
            .await?;
        Ok(rows.into_iter().next())
    }

    /// `POST /rest/v1/rpc/create_org` — P0-1 security definer.
    pub async fn create_org(&self, access_token: &str, name: &str) -> Result<Org, AppError> {
        #[derive(Serialize)]
        struct Args<'a> {
            p_name: &'a str,
        }
        self.rest
            .rpc(
                "create_org",
                &Args {
                    p_name: name.trim(),
                },
                access_token,
            )
            .await
    }

    pub async fn get_org(&self, access_token: &str, org_id: Uuid) -> Result<Option<Org>, AppError> {
        let rows: Vec<Org> = self
            .rest
            .get(
                "orgs",
                &[("id", &format!("eq.{org_id}")), ("select", ORG_SELECT)],
                access_token,
            )
            .await?;
        Ok(rows.into_iter().next())
    }
}
