//! Profile endpoints.

use crate::middleware::AuthUser;
use crate::AppError;
use crate::AppState;
use axum::extract::State;
use axum::Json;
use crate::models::Profile;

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
