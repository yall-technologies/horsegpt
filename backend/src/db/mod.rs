//! Supabase data access via PostgREST.
//!
//! # Decision (v0)
//! `supabase_rs` is an **unofficial** HTTPS REST client for Supabase PostgREST
//! (`/rest/v1/...`). Accepted for v0. Follow-up: ADR on whether to stay on
//! PostgREST-via-HTTP or move to `sqlx`/direct Postgres (pooled sockets, migrations
//! ownership, RLS testing story). Checklist only here — no ADR markdown until filed.
//!
//! This is **not** a `sqlx` / Postgres connection pool. There are no pooled SQL
//! sockets; each query is an authenticated HTTP request. Use RLS + the
//! appropriate key (anon vs service role) accordingly.

use crate::config::{Config, SecretString};
use anyhow::Result;
use reqwest::Client;
use std::sync::Arc;
use std::time::Duration;
use supabase_rs::SupabaseClient;

/// Shared DB handle: Arc-wrapped REST client + metadata for health checks.
#[derive(Clone)]
pub struct Db {
    client: Arc<SupabaseClient>,
    /// Reused for [`Db::ping`] — never rebuild per call.
    http: Client,
    base_url: String,
    /// Kept only for PostgREST health probes (never logged / Debug-printed).
    api_key: SecretString,
    configured: bool,
}

impl std::fmt::Debug for Db {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("Db")
            .field("base_url", &self.base_url)
            .field("api_key", &self.api_key)
            .field("configured", &self.configured)
            .finish_non_exhaustive()
    }
}

impl Db {
    /// Build a Supabase REST client from runtime config.
    pub fn connect(config: &Config) -> Result<Self> {
        let client = SupabaseClient::new(
            config.supabase_url.clone(),
            config.supabase_key.expose().to_owned(),
        )?;

        let http = Client::builder()
            .timeout(Duration::from_secs(5))
            .use_rustls_tls()
            .build()?;

        Ok(Self {
            client: Arc::new(client),
            http,
            base_url: config.supabase_url.trim_end_matches('/').to_string(),
            api_key: config.supabase_key.clone(),
            configured: config.supabase_configured(),
        })
    }

    /// Borrow the underlying Supabase REST client.
    pub fn client(&self) -> &SupabaseClient {
        &self.client
    }

    /// Shared ownership of the REST client for repositories/services.
    pub fn client_arc(&self) -> Arc<SupabaseClient> {
        Arc::clone(&self.client)
    }

    /// Whether config looks like a real project URL + key (no connectivity check).
    pub fn is_configured(&self) -> bool {
        self.configured
    }

    /// Lightweight PostgREST reachability probe (`GET {url}/rest/v1/`).
    ///
    /// Returns `Ok(())` when the HTTP stack answers (including auth/OpenAPI-style
    /// responses). Network failures and surprising statuses surface as `Err`.
    pub async fn ping(&self) -> Result<(), String> {
        if !self.configured {
            return Err("supabase not configured".into());
        }

        let url = format!("{}/rest/v1/", self.base_url);
        let key = self.api_key.expose();

        let response = self
            .http
            .get(&url)
            .header("apikey", key)
            .header("Authorization", format!("Bearer {key}"))
            .send()
            .await
            .map_err(|e| format!("postgrest unreachable: {e}"))?;

        let status = response.status();
        // 2xx = healthy OpenAPI/root; 4xx still proves PostgREST is answering.
        if status.is_success() || status.is_client_error() {
            Ok(())
        } else {
            Err(format!("postgrest unexpected status {status}"))
        }
    }
}

/// Convenience factory used by `main` and tests.
pub fn create_client(config: &Config) -> Result<Db> {
    Db::connect(config)
}
