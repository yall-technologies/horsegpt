//! Horse endpoints.

use crate::middleware::AuthUser;
use crate::models::{Horse, Visibility};
use crate::repositories::NewHorse;
use crate::AppError;
use crate::AppState;
use axum::extract::{Query, State};
use axum::Json;
use chrono::NaiveDate;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use uuid::Uuid;

#[derive(Debug, Deserialize)]
pub struct ListHorsesQuery {
    /// Required for now — membership → default-org resolution is deferred.
    pub org_id: Option<Uuid>,
}

#[derive(Debug, Deserialize, Serialize)]
pub struct CreateHorseBody {
    pub org_id: Uuid,
    pub name: String,
    #[serde(default)]
    pub profile_id: Option<Uuid>,
    #[serde(default)]
    pub breed: Option<String>,
    #[serde(default)]
    pub sex: Option<String>,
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
    pub visibility: Option<Visibility>,
    #[serde(default)]
    pub facts: Option<Value>,
}

/// `GET /api/horses?org_id=`
pub async fn list_horses(
    State(state): State<AppState>,
    auth: AuthUser,
    Query(query): Query<ListHorsesQuery>,
) -> Result<Json<Vec<Horse>>, AppError> {
    let org_id = query.org_id.ok_or_else(|| {
        AppError::BadRequest(
            "org_id query parameter is required (org membership lookup not yet implemented)"
                .into(),
        )
    })?;

    let horses = state
        .horses
        .list_by_org(&auth.access_token, org_id)
        .await?;
    Ok(Json(horses))
}

/// `POST /api/horses`
pub async fn create_horse(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(body): Json<CreateHorseBody>,
) -> Result<Json<Horse>, AppError> {
    if body.name.trim().is_empty() {
        return Err(AppError::BadRequest("name is required".into()));
    }

    let new = NewHorse {
        org_id: body.org_id,
        name: body.name.trim().to_owned(),
        profile_id: body.profile_id,
        breed: body.breed,
        sex: body.sex,
        color: body.color,
        foal_date: body.foal_date,
        registration_number: body.registration_number,
        registration_body: body.registration_body,
        discipline: body.discipline,
        main_role: body.main_role,
        notes: body.notes,
        current_location: body.current_location,
        visibility: body.visibility,
        facts: body.facts,
    };

    let horse = state.horses.create(&auth.access_token, &new).await?;
    Ok(Json(horse))
}
