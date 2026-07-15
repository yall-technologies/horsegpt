//! Database handle — PostgREST via [`RestClient`] only (P1-1: no supabase_rs).

use crate::config::Config;
use crate::repositories::RestClient;
use anyhow::Result;

/// Shared DB handle: RestClient + config presence flag.
#[derive(Clone)]
pub struct Db {
    rest: RestClient,
    configured: bool,
}

impl std::fmt::Debug for Db {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("Db")
            .field("configured", &self.configured)
            .field("rest", &self.rest)
            .finish()
    }
}

impl Db {
    pub fn connect(config: &Config) -> Result<Self> {
        let rest = RestClient::new(&config.supabase_url, config.supabase_key.expose())
            .map_err(|e| anyhow::anyhow!("{e}"))?;
        Ok(Self {
            rest,
            configured: config.supabase_configured(),
        })
    }

    pub fn rest(&self) -> &RestClient {
        &self.rest
    }

    pub fn is_configured(&self) -> bool {
        self.configured
    }

    pub async fn ping(&self) -> Result<(), String> {
        if !self.configured {
            return Err("supabase not configured".into());
        }
        self.rest.ping().await
    }
}

pub fn create_client(config: &Config) -> Result<Db> {
    Db::connect(config)
}
