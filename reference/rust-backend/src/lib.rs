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
pub mod util;

pub use config::{Config, Environment, SecretString};
pub use db::Db;
pub use error::AppError;
pub use models::{MessageRole, ProfileKind, ProfileStatus, Visibility};
pub use repositories::{
    ConversationRepository, HorseRepository, OrgRepository, ProfileRepository, RestClient,
};
pub use services::LlmService;

use crate::middleware::ChatRateLimit;

#[derive(Clone)]
pub struct AppState {
    pub config: Config,
    pub db: Db,
    pub orgs: OrgRepository,
    pub profiles: ProfileRepository,
    pub horses: HorseRepository,
    pub conversations: ConversationRepository,
    pub llm: Option<LlmService>,
    pub chat_rate_limit: ChatRateLimit,
}

impl AppState {
    pub fn new(config: Config, db: Db) -> Result<Self, AppError> {
        let rest = db.rest().clone();
        let llm = if config.ollama_configured() {
            Some(LlmService::from_config(&config)?)
        } else {
            None
        };

        Ok(Self {
            orgs: OrgRepository::new(rest.clone()),
            profiles: ProfileRepository::new(rest.clone()),
            horses: HorseRepository::new(rest.clone()),
            conversations: ConversationRepository::new(rest),
            llm,
            chat_rate_limit: ChatRateLimit::new(),
            config,
            db,
        })
    }
}
