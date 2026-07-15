//! `public.profiles` via PostgREST (RLS with caller JWT).

use super::rest::RestClient;
use crate::error::AppError;
use crate::models::{Profile, ProfileKind, ProfileStatus};
use serde::Serialize;
use serde_json::Value;
use uuid::Uuid;

#[derive(Clone)]
pub struct ProfileRepository {
    rest: RestClient,
}

#[derive(Debug, Clone, Serialize)]
pub struct NewProfile {
    pub kind: ProfileKind,
    pub status: ProfileStatus,
    pub slug: String,
    pub display_name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub owner_org_id: Option<Uuid>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub auth_user_id: Option<Uuid>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub vertical: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub facts: Option<Value>,
}

impl ProfileRepository {
    pub fn new(rest: RestClient) -> Self {
        Self { rest }
    }

    pub async fn get_by_id(
        &self,
        access_token: &str,
        id: Uuid,
    ) -> Result<Option<Profile>, AppError> {
        let rows: Vec<Profile> = self
            .rest
            .get(
                "profiles",
                &[("id", &format!("eq.{id}")), ("select", "*")],
                access_token,
            )
            .await?;
        Ok(rows.into_iter().next())
    }

    pub async fn get_by_auth_user_id(
        &self,
        access_token: &str,
        auth_user_id: Uuid,
    ) -> Result<Option<Profile>, AppError> {
        let rows: Vec<Profile> = self
            .rest
            .get(
                "profiles",
                &[
                    ("auth_user_id", &format!("eq.{auth_user_id}")),
                    ("select", "*"),
                ],
                access_token,
            )
            .await?;
        Ok(rows.into_iter().next())
    }

    pub async fn list_by_org(
        &self,
        access_token: &str,
        org_id: Uuid,
    ) -> Result<Vec<Profile>, AppError> {
        self.rest
            .get(
                "profiles",
                &[
                    ("owner_org_id", &format!("eq.{org_id}")),
                    ("select", "*"),
                ],
                access_token,
            )
            .await
    }

    pub async fn create(
        &self,
        access_token: &str,
        new: &NewProfile,
    ) -> Result<Profile, AppError> {
        let rows: Vec<Profile> = self
            .rest
            .post_returning("profiles", new, access_token)
            .await?;
        rows.into_iter()
            .next()
            .ok_or_else(|| AppError::Internal("profile create returned empty".into()))
    }
}
