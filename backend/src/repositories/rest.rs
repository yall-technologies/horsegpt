//! Thin PostgREST HTTP client. Uses the caller's JWT for RLS (`Authorization`).

use crate::error::AppError;
use crate::util::truncate_chars;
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

impl std::fmt::Debug for RestClient {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("RestClient")
            .field("base_url", &self.base_url)
            .field("apikey", &"[REDACTED]")
            .finish_non_exhaustive()
    }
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

    /// `POST /rest/v1/rpc/{fn}` — JSON args; returns decoded body.
    pub async fn rpc<T: DeserializeOwned, B: Serialize>(
        &self,
        function: &str,
        args: &B,
        access_token: &str,
    ) -> Result<T, AppError> {
        let url = format!("{}/rest/v1/rpc/{}", self.base_url, function);
        let response = self
            .http
            .post(&url)
            .header("apikey", &self.apikey)
            .header("Authorization", format!("Bearer {access_token}"))
            .header("Accept", "application/json")
            .json(args)
            .send()
            .await
            .map_err(|e| AppError::Internal(format!("postgrest rpc: {e}")))?;

        Self::into_json(response).await
    }

    /// Lightweight PostgREST reachability probe (P1-1 path — no supabase_rs).
    pub async fn ping(&self) -> Result<(), String> {
        let url = format!("{}/rest/v1/", self.base_url);
        let response = self
            .http
            .get(&url)
            .header("apikey", &self.apikey)
            .header("Authorization", format!("Bearer {}", self.apikey))
            .timeout(Duration::from_secs(5))
            .send()
            .await
            .map_err(|e| format!("postgrest unreachable: {e}"))?;

        let status = response.status();
        if status.is_success() || status.is_client_error() {
            Ok(())
        } else {
            Err(format!("postgrest unexpected status {status}"))
        }
    }

    async fn into_json<T: DeserializeOwned>(response: reqwest::Response) -> Result<T, AppError> {
        let status = response.status();
        let text = response
            .text()
            .await
            .map_err(|e| AppError::Internal(format!("postgrest body: {e}")))?;

        if status.is_success() {
            return serde_json::from_str(&text).map_err(|e| {
                AppError::Internal(format!(
                    "postgrest decode: {e}; body={}",
                    truncate_chars(&text, 80)
                ))
            });
        }

        Err(map_status(status, &text))
    }
}

fn map_status(status: StatusCode, body: &str) -> AppError {
    // P2-6: log full body; clients get generic messages only.
    tracing::debug!(%status, body = %truncate_chars(body, 400), "postgrest error");
    match status {
        StatusCode::UNAUTHORIZED => AppError::Unauthorized,
        StatusCode::FORBIDDEN => AppError::Forbidden,
        StatusCode::NOT_FOUND => AppError::NotFound("resource not found".into()),
        StatusCode::BAD_REQUEST | StatusCode::UNPROCESSABLE_ENTITY | StatusCode::CONFLICT => {
            AppError::BadRequest("invalid request".into())
        }
        StatusCode::TOO_MANY_REQUESTS => AppError::RateLimited,
        _ => AppError::Internal(format!("postgrest {status}")),
    }
}
