//! Thin PostgREST HTTP client. Uses the caller's JWT for RLS (`Authorization`).

use crate::error::AppError;
use reqwest::{Client, StatusCode};
use serde::de::DeserializeOwned;
use serde::Serialize;
use std::time::Duration;

#[derive(Clone)]
pub struct RestClient {
    http: Client,
    base_url: String,
    apikey: String,
}

impl RestClient {
    pub fn new(supabase_url: &str, apikey: &str) -> Result<Self, AppError> {
        let http = Client::builder()
            .timeout(Duration::from_secs(15))
            .use_rustls_tls()
            .build()
            .map_err(|e| AppError::Internal(e.to_string()))?;

        Ok(Self {
            http,
            base_url: supabase_url.trim_end_matches('/').to_string(),
            apikey: apikey.to_owned(),
        })
    }

    /// `GET /rest/v1/{table}?…` → JSON body (array or object).
    pub async fn get<T: DeserializeOwned>(
        &self,
        table: &str,
        query: &[(&str, &str)],
        access_token: &str,
    ) -> Result<T, AppError> {
        let url = format!("{}/rest/v1/{}", self.base_url, table);
        let response = self
            .http
            .get(&url)
            .query(query)
            .header("apikey", &self.apikey)
            .header("Authorization", format!("Bearer {access_token}"))
            .header("Accept", "application/json")
            .send()
            .await
            .map_err(|e| AppError::Internal(format!("postgrest get: {e}")))?;

        Self::into_json(response).await
    }

    /// `POST /rest/v1/{table}` with `Prefer: return=representation`.
    pub async fn post_returning<T: DeserializeOwned, B: Serialize>(
        &self,
        table: &str,
        body: &B,
        access_token: &str,
    ) -> Result<T, AppError> {
        let url = format!("{}/rest/v1/{}", self.base_url, table);
        let response = self
            .http
            .post(&url)
            .header("apikey", &self.apikey)
            .header("Authorization", format!("Bearer {access_token}"))
            .header("Accept", "application/json")
            .header("Prefer", "return=representation")
            .json(body)
            .send()
            .await
            .map_err(|e| AppError::Internal(format!("postgrest post: {e}")))?;

        Self::into_json(response).await
    }

    async fn into_json<T: DeserializeOwned>(response: reqwest::Response) -> Result<T, AppError> {
        let status = response.status();
        let text = response
            .text()
            .await
            .map_err(|e| AppError::Internal(format!("postgrest body: {e}")))?;

        if status.is_success() {
            return serde_json::from_str(&text).map_err(|e| {
                AppError::Internal(format!("postgrest decode: {e}; body={text}"))
            });
        }

        Err(map_status(status, &text))
    }
}

fn map_status(status: StatusCode, body: &str) -> AppError {
    let snippet = truncate(body, 240);
    match status {
        StatusCode::UNAUTHORIZED => AppError::Unauthorized,
        StatusCode::FORBIDDEN => AppError::Forbidden,
        StatusCode::NOT_FOUND => AppError::NotFound(snippet),
        StatusCode::BAD_REQUEST | StatusCode::UNPROCESSABLE_ENTITY | StatusCode::CONFLICT => {
            AppError::BadRequest(snippet)
        }
        _ => AppError::Internal(format!("postgrest {status}: {snippet}")),
    }
}

fn truncate(s: &str, max: usize) -> String {
    if s.len() <= max {
        s.to_owned()
    } else {
        format!("{}…", &s[..max])
    }
}
