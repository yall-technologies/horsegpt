//! HorseGPT API library crate — domains, wiring, and HTTP surface.

pub mod config;
pub mod db;
pub mod error;
pub mod handlers;
pub mod middleware;
pub mod models;
pub mod repositories;
pub mod routes;
pub mod services;

pub use config::{Config, Environment, SecretString};
pub use db::Db;
pub use error::AppError;
pub use models::{MessageRole, ProfileKind, ProfileStatus, Visibility};
pub use repositories::{HorseRepository, ProfileRepository, RestClient};
pub use services::LlmService;

/// Shared application state for axum handlers.
#[derive(Clone)]
pub struct AppState {
    pub config: Config,
    pub db: Db,
    pub profiles: ProfileRepository,
    pub horses: HorseRepository,
    /// Present when `OLLAMA_CLOUD_API_KEY` is set; chat routes return 500 if missing.
    pub llm: Option<LlmService>,
}

impl AppState {
    /// Wire config + PostgREST clients into repositories; LLM if key present.
    pub fn new(config: Config, db: Db) -> Result<Self, AppError> {
        let rest = RestClient::new(&config.supabase_url, config.supabase_key.expose())?;
        let llm = if config.ollama_configured() {
            Some(LlmService::from_config(&config)?)
        } else {
            None
        };

        Ok(Self {
            profiles: ProfileRepository::new(rest.clone()),
            horses: HorseRepository::new(rest),
            llm,
            config,
            db,
        })
    }
}
