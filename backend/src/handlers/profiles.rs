//! Profile endpoints.

use crate::middleware::AuthUser;
use crate::models::{Profile, ProfileKind, ProfileStatus};
use crate::repositories::NewProfile;
use crate::AppError;
use crate::AppState;
use axum::extract::State;
use axum::Json;
use serde::Deserialize;

/// `GET /api/profiles/me` — profile where `auth_user_id` = JWT `sub`.
pub async fn profile_me(
    State(state): State<AppState>,
    auth: AuthUser,
) -> Result<Json<Profile>, AppError> {
    let profile = state
        .profiles
        .get_by_auth_user_id(&auth.access_token, auth.user_id)
        .await?
        .ok_or_else(|| AppError::NotFound("profile not found for this user".into()))?;
    Ok(Json(profile))
}

#[derive(Debug, Deserialize)]
pub struct CreateProfileBody {
    pub slug: String,
    pub display_name: String,
    #[serde(default)]
    pub vertical: Option<String>,
}

/// `POST /api/profiles` — provision person profile for the JWT user (P1-2).
pub async fn create_profile(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(body): Json<CreateProfileBody>,
) -> Result<Json<Profile>, AppError> {
    if let Some(existing) = state
        .profiles
        .get_by_auth_user_id(&auth.access_token, auth.user_id)
        .await?
    {
        return Ok(Json(existing));
    }

    let slug = body.slug.trim();
    let display_name = body.display_name.trim();
    if slug.is_empty() || display_name.is_empty() {
        return Err(AppError::BadRequest(
            "slug and display_name are required".into(),
        ));
    }

    let new = NewProfile {
        kind: ProfileKind::Person,
        status: ProfileStatus::Claimed,
        slug: slug.to_owned(),
        display_name: display_name.to_owned(),
        owner_org_id: None,
        auth_user_id: Some(auth.user_id),
        vertical: body.vertical,
        facts: None,
    };

    let profile = state.profiles.create(&auth.access_token, &new).await?;
    Ok(Json(profile))
}
