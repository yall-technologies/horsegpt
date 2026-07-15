//! Runtime configuration loaded from environment variables.

use anyhow::{bail, Context, Result};

/// Deployment environment — drives validation strictness.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Environment {
    Development,
    Production,
}

impl Environment {
    fn from_env_value(raw: &str) -> Self {
        match raw.trim().to_ascii_lowercase().as_str() {
            "production" | "prod" => Self::Production,
            _ => Self::Development,
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Development => "development",
            Self::Production => "production",
        }
    }
}

#[derive(Clone)]
pub struct Config {
    pub env: Environment,
    pub supabase_url: String,
    pub supabase_key: String,
    /// Project JWT secret (Dashboard → Settings → API → JWT Secret).
    /// Used to verify `Authorization: Bearer` access tokens (HS256).
    pub supabase_jwt_secret: String,
    pub bind_addr: String,
    /// Allowed browser origins for CORS (comma-separated in `CORS_ORIGINS`).
    pub cors_origins: Vec<String>,

    /// Ollama Cloud OpenAI-compatible base (e.g. `https://ollama.com/v1`).
    pub ollama_cloud_base_url: String,
    /// Primary API key — required to construct [`crate::services::LlmService`].
    pub ollama_cloud_api_key: Option<String>,
    /// Optional secondary key for failover / alternate quota.
    pub ollama_cloud_api_key_2: Option<String>,
    pub ollama_cloud_model_fast: String,
    pub ollama_cloud_model_deep: String,
}

impl std::fmt::Debug for Config {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("Config")
            .field("env", &self.env)
            .field("supabase_url", &self.supabase_url)
            .field("supabase_key_set", &!self.supabase_key.is_empty())
            .field("supabase_jwt_secret_set", &!self.supabase_jwt_secret.is_empty())
            .field("bind_addr", &self.bind_addr)
            .field("cors_origins", &self.cors_origins)
            .field("ollama_cloud_base_url", &self.ollama_cloud_base_url)
            .field("ollama_cloud_api_key_set", &self.ollama_cloud_api_key.is_some())
            .field("ollama_cloud_api_key_2_set", &self.ollama_cloud_api_key_2.is_some())
            .field("ollama_cloud_model_fast", &self.ollama_cloud_model_fast)
            .field("ollama_cloud_model_deep", &self.ollama_cloud_model_deep)
            .finish()
    }
}

const DEV_SUPABASE_URL: &str = "http://127.0.0.1:54321";
const DEV_SUPABASE_KEY: &str = "anon-key-placeholder";
const DEV_JWT_SECRET: &str = "jwt-secret-placeholder";
const DEV_BIND_ADDR: &str = "127.0.0.1:8080";
const DEV_OLLAMA_BASE: &str = "https://ollama.com/v1";
const DEV_OLLAMA_MODEL_FAST: &str = "llama3.2";
const DEV_OLLAMA_MODEL_DEEP: &str = "qwen2.5:14b";

impl Config {
    /// Load from env with sensible local defaults (no secrets hardcoded).
    ///
    /// When `ENV=production` (or `prod`), Supabase URL/key/JWT secret are required
    /// and placeholders are rejected. Ollama primary key is required in production.
    pub fn from_env() -> Result<Self> {
        let _ = dotenvy::dotenv();

        let env = Environment::from_env_value(
            &std::env::var("ENV")
                .or_else(|_| std::env::var("APP_ENV"))
                .unwrap_or_else(|_| "development".into()),
        );

        let (supabase_url, supabase_key, supabase_jwt_secret) = match env {
            Environment::Production => {
                let url = require_nonempty("SUPABASE_URL")?;
                let key = require_nonempty("SUPABASE_KEY")?;
                let jwt_secret = require_nonempty("SUPABASE_JWT_SECRET")?;
                if is_placeholder_key(&key) {
                    bail!(
                        "SUPABASE_KEY looks like a placeholder; set a real anon/service key when ENV=production"
                    );
                }
                if is_placeholder_url(&url) {
                    bail!(
                        "SUPABASE_URL looks like a local/default placeholder; set a real project URL when ENV=production"
                    );
                }
                if is_placeholder_jwt_secret(&jwt_secret) {
                    bail!(
                        "SUPABASE_JWT_SECRET looks like a placeholder; set the project JWT secret when ENV=production"
                    );
                }
                (url, key, jwt_secret)
            }
            Environment::Development => (
                env_or("SUPABASE_URL", DEV_SUPABASE_URL),
                env_or("SUPABASE_KEY", DEV_SUPABASE_KEY),
                env_or("SUPABASE_JWT_SECRET", DEV_JWT_SECRET),
            ),
        };

        let bind_addr = env_or("BIND_ADDR", DEV_BIND_ADDR);
        let cors_origins = parse_cors_origins(std::env::var("CORS_ORIGINS").ok().as_deref());

        let ollama_cloud_base_url = env_or("OLLAMA_CLOUD_BASE_URL", DEV_OLLAMA_BASE);
        let ollama_cloud_api_key = optional_secret("OLLAMA_CLOUD_API_KEY");
        let ollama_cloud_api_key_2 = optional_secret("OLLAMA_CLOUD_API_KEY_2");
        let ollama_cloud_model_fast = env_or("OLLAMA_CLOUD_MODEL_FAST", DEV_OLLAMA_MODEL_FAST);
        let ollama_cloud_model_deep = env_or("OLLAMA_CLOUD_MODEL_DEEP", DEV_OLLAMA_MODEL_DEEP);

        if env == Environment::Production {
            match &ollama_cloud_api_key {
                None => bail!("OLLAMA_CLOUD_API_KEY is required when ENV=production"),
                Some(k) if is_placeholder_ollama_key(k) => {
                    bail!("OLLAMA_CLOUD_API_KEY looks like a placeholder when ENV=production")
                }
                _ => {}
            }
        }

        Ok(Self {
            env,
            supabase_url,
            supabase_key,
            supabase_jwt_secret,
            bind_addr,
            cors_origins,
            ollama_cloud_base_url,
            ollama_cloud_api_key,
            ollama_cloud_api_key_2,
            ollama_cloud_model_fast,
            ollama_cloud_model_deep,
        })
    }

    /// True when URL/key look intentionally set (not empty / not placeholder key).
    pub fn supabase_configured(&self) -> bool {
        let url = self.supabase_url.trim();
        let key = self.supabase_key.trim();
        !url.is_empty() && !key.is_empty() && !is_placeholder_key(key)
    }

    /// Whether a usable primary Ollama Cloud key is present (never logs the value).
    pub fn ollama_configured(&self) -> bool {
        self.ollama_cloud_api_key
            .as_ref()
            .map(|k| !is_placeholder_ollama_key(k))
            .unwrap_or(false)
    }

    /// Safe for tracing: key presence only, never the secret itself.
    pub fn ollama_key_status(&self) -> (bool, bool) {
        (
            self.ollama_cloud_api_key.is_some(),
            self.ollama_cloud_api_key_2.is_some(),
        )
    }
}

fn require_nonempty(key: &str) -> Result<String> {
    let value = std::env::var(key)
        .with_context(|| format!("{key} is required when ENV=production"))?;
    let value = value.trim().to_string();
    if value.is_empty() {
        bail!("{key} is required when ENV=production (was empty)");
    }
    Ok(value)
}

fn env_or(key: &str, default: &str) -> String {
    std::env::var(key)
        .ok()
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty())
        .unwrap_or_else(|| default.to_string())
}

fn optional_secret(key: &str) -> Option<String> {
    std::env::var(key)
        .ok()
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty() && !is_placeholder_ollama_key(v))
}

fn is_placeholder_key(key: &str) -> bool {
    matches!(
        key.trim(),
        "" | "anon-key-placeholder" | "your-anon-or-service-role-key" | "changeme"
    )
}

fn is_placeholder_jwt_secret(secret: &str) -> bool {
    matches!(
        secret.trim(),
        "" | "jwt-secret-placeholder" | "your-supabase-jwt-secret" | "changeme"
    )
}

fn is_placeholder_ollama_key(key: &str) -> bool {
    matches!(
        key.trim(),
        "" | "your-ollama-cloud-api-key"
            | "your-ollama-cloud-api-key-2"
            | "changeme"
            | "ollama-api-key-placeholder"
    )
}

fn is_placeholder_url(url: &str) -> bool {
    let u = url.trim().trim_end_matches('/');
    u.is_empty()
        || u == DEV_SUPABASE_URL
        || u == "http://localhost:54321"
        || u.contains("your-project")
}

fn parse_cors_origins(raw: Option<&str>) -> Vec<String> {
    match raw {
        Some(s) if !s.trim().is_empty() => s
            .split(',')
            .map(str::trim)
            .filter(|o| !o.is_empty())
            .map(str::to_string)
            .collect(),
        _ => default_cors_origins(),
    }
}

fn default_cors_origins() -> Vec<String> {
    vec![
        "http://localhost:3000".into(),
        "http://127.0.0.1:3000".into(),
        "http://localhost:5173".into(),
        "http://127.0.0.1:5173".into(),
        "http://localhost:8080".into(),
        "http://127.0.0.1:8080".into(),
    ]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn placeholder_detection() {
        assert!(is_placeholder_key("anon-key-placeholder"));
        assert!(is_placeholder_url("http://127.0.0.1:54321"));
        assert!(!is_placeholder_key("eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.example"));
        assert!(!is_placeholder_url("https://abcd.supabase.co"));
        assert!(is_placeholder_ollama_key("your-ollama-cloud-api-key"));
    }

    #[test]
    fn cors_defaults_when_unset() {
        let origins = parse_cors_origins(None);
        assert!(origins.iter().any(|o| o.contains("localhost:3000")));
    }

    #[test]
    fn cors_parses_csv() {
        let origins = parse_cors_origins(Some("https://app.example.com, http://localhost:4000"));
        assert_eq!(
            origins,
            vec!["https://app.example.com", "http://localhost:4000"]
        );
    }
}
