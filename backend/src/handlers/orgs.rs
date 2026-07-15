//! Org onboarding endpoints (P1-2) — create via `create_org` RPC (P0-1).

use crate::middleware::AuthUser;
use crate::repositories::{Org, OrgMembership};
use crate::AppError;
use crate::AppState;
use axum::extract::State;
use axum::Json;
use serde::{Deserialize, Serialize};

#[derive(Debug, Deserialize)]
pub struct CreateOrgBody {
    pub name: String,
}

#[derive(Debug, Serialize)]
pub struct OrgWithRole {
    #[serde(flatten)]
    pub org: Org,
    pub role: crate::models::OrgRole,
}

/// `GET /api/orgs` — memberships for the authenticated user.
pub async fn list_orgs(
    State(state): State<AppState>,
    auth: AuthUser,
) -> Result<Json<Vec<OrgMembership>>, AppError> {
    let memberships = state
        .orgs
        .memberships_for_user(&auth.access_token, auth.user_id)
        .await?;
    Ok(Json(memberships))
}

/// `POST /api/orgs` — `create_org` RPC; caller becomes owner.
pub async fn create_org(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(body): Json<CreateOrgBody>,
) -> Result<Json<Org>, AppError> {
    let name = body.name.trim();
    if name.is_empty() {
        return Err(AppError::BadRequest("name is required".into()));
    }
    let org = state.orgs.create_org(&auth.access_token, name).await?;
    Ok(Json(org))
}
