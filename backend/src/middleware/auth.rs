//! Supabase Auth JWT verification (HS256 via `SUPABASE_JWT_SECRET`).

use crate::error::AppError;
use axum::extract::{FromRequestParts, Request};
use axum::http::{header, request::Parts, HeaderMap};
use axum::middleware::Next;
use axum::response::Response;
use jsonwebtoken::{decode, Algorithm, DecodingKey, Validation};
use serde::Deserialize;
use uuid::Uuid;

/// Authenticated caller attached by [`require_auth`].
#[derive(Debug, Clone)]
pub struct AuthUser {
    pub user_id: Uuid,
    /// Raw bearer token — pass to repositories so PostgREST RLS sees `auth.uid()`.
    pub access_token: String,
    pub role: Option<String>,
    pub email: Option<String>,
}

#[derive(Debug, Deserialize)]
struct Claims {
    sub: String,
    #[serde(default)]
    role: Option<String>,
    #[serde(default)]
    email: Option<String>,
}

/// Reject missing/invalid Bearer JWTs; insert [`AuthUser`] into request extensions.
pub async fn require_auth(
    jwt_secret: String,
    mut req: Request,
    next: Next,
) -> Result<Response, AppError> {
    let token = extract_bearer(req.headers())?.to_owned();
    let user = verify_token(&jwt_secret, &token)?;
    req.extensions_mut().insert(user);
    Ok(next.run(req).await)
}

/// Verify a Supabase access token with the project JWT secret (HS256).
pub fn verify_token(jwt_secret: &str, token: &str) -> Result<AuthUser, AppError> {
    if jwt_secret.trim().is_empty() || is_placeholder_secret(jwt_secret) {
        return Err(AppError::Unauthorized);
    }

    let mut validation = Validation::new(Algorithm::HS256);
    // P2-3: Supabase access tokens use aud = "authenticated".
    validation.set_audience(&["authenticated"]);
    validation.set_required_spec_claims(&["sub", "exp", "aud"]);

    let data = decode::<Claims>(
        token,
        &DecodingKey::from_secret(jwt_secret.as_bytes()),
        &validation,
    )
    .map_err(|_| AppError::Unauthorized)?;

    let user_id = Uuid::parse_str(&data.claims.sub).map_err(|_| AppError::Unauthorized)?;

    Ok(AuthUser {
        user_id,
        access_token: token.to_owned(),
        role: data.claims.role,
        email: data.claims.email,
    })
}

fn extract_bearer(headers: &HeaderMap) -> Result<&str, AppError> {
    let value = headers
        .get(header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .ok_or(AppError::Unauthorized)?;

    value
        .strip_prefix("Bearer ")
        .or_else(|| value.strip_prefix("bearer "))
        .map(str::trim)
        .filter(|t| !t.is_empty())
        .ok_or(AppError::Unauthorized)
}

fn is_placeholder_secret(secret: &str) -> bool {
    matches!(
        secret.trim(),
        "" | "your-supabase-jwt-secret" | "changeme" | "jwt-secret-placeholder"
    )
}

impl<S> FromRequestParts<S> for AuthUser
where
    S: Send + Sync,
{
    type Rejection = AppError;

    async fn from_request_parts(parts: &mut Parts, _state: &S) -> Result<Self, Self::Rejection> {
        parts
            .extensions
            .get::<AuthUser>()
            .cloned()
            .ok_or(AppError::Unauthorized)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use jsonwebtoken::{encode, EncodingKey, Header};
    use serde::Serialize;

    #[derive(Serialize)]
    struct TestClaims {
        sub: String,
        exp: usize,
        aud: String,
        role: String,
    }

    fn mint(secret: &str, sub: &str) -> String {
        let claims = TestClaims {
            sub: sub.into(),
            exp: (chrono::Utc::now().timestamp() as usize) + 3600,
            aud: "authenticated".into(),
            role: "authenticated".into(),
        };
        encode(
            &Header::new(Algorithm::HS256),
            &claims,
            &EncodingKey::from_secret(secret.as_bytes()),
        )
        .unwrap()
    }

    #[test]
    fn rejects_placeholder_secret() {
        assert!(verify_token("changeme", "anything").is_err());
    }

    #[test]
    fn accepts_valid_hs256_token() {
        let secret = "test-jwt-secret-for-unit-tests-only";
        let uid = Uuid::new_v4();
        let token = mint(secret, &uid.to_string());
        let user = verify_token(secret, &token).expect("valid");
        assert_eq!(user.user_id, uid);
        assert_eq!(user.role.as_deref(), Some("authenticated"));
    }

    #[test]
    fn rejects_tampered_token() {
        let secret = "test-jwt-secret-for-unit-tests-only";
        let token = mint(secret, &Uuid::new_v4().to_string());
        assert!(verify_token("other-secret", &token).is_err());
    }
}
