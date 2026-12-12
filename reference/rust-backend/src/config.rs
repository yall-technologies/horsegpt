//! Runtime configuration loaded from environment variables.

use anyhow::{bail, Context, Result};
use axum::http::HeaderValue;

/// Opaque secret string — `Debug` always redacts; use [`SecretString::expose`] at call sites.
#[derive(Clone)]
pub struct SecretString(String);

impl SecretString {
    pub fn new(value: impl Into<String>) -> Self {
        Self(value.into())
    }

    pub fn expose(&self) -> &str {
        &self.0
    }

    pub fn is_empty(&self) -> bool {
        self.0.is_empty()
    }
}

impl std::fmt::Debug for SecretString {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("[REDACTED]")
    }
}

impl From<String> for SecretString {
    fn from(value: String) -> Self {
        Self(value)
    }
}

impl From<&str> for SecretString {
    fn from(value: &str) -> Self {
        Self(value.to_owned())
    }
}

/// Deployment environment — drives validation strictness.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Environment {
    Development,
    Production,
    /// Used by automated tests / CI when `ENV=test`.
    Test,
}

impl Environment {
    /// Parse `ENV` / `APP_ENV`. Empty string defaults to Development; unknown values error.
    ///
    /// Allow-list is **case-sensitive**: `development`/`dev`, `production`/`prod`, `test`.
    /// Typos like `Production` or `staging` must not silently fall through to Development.
    pub fn from_env_value(raw: &str) -> Result<Self> {
        match raw.trim() {
            "" | "development" | "dev" => Ok(Self::Development),
            "production" | "prod" => Ok(Self::Production),
            "test" => Ok(Self::Test),
            other => bail!(
                "unrecognized ENV/APP_ENV value `{other}`; \
                 expected development|dev|production|prod|test (lowercase)"
            ),
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Development => "development",
            Self::Production => "production",
            Self::Test => "test",
        }
    }

    pub fn is_production(self) -> bool {
        matches!(self, Self::Production)
    }
}

#[derive(Clone)]
pub struct Config {
    pub env: Environment,
    pub supabase_url: String,
    pub supabase_key: SecretString,
    /// Project JWT secret (Dashboard → Settings → API → JWT Secret).
    /// Used to verify `Authorization: Bearer` access tokens (HS256).
    pub supabase_jwt_secret: SecretString,
    pub bind_addr: String,
    /// Allowed browser origins for CORS (comma-separated in `CORS_ORIGINS`).
    pub cors_origins: Vec<String>,

    /// Ollama Cloud OpenAI-compatible base (e.g. `https://ollama.com/v1`).
    pub ollama_cloud_base_url: String,
    /// Primary API key — required to construct [`crate::services::LlmService`].
    pub ollama_cloud_api_key: Option<SecretString>,
    /// Optional secondary key for failover / alternate quota.
    pub ollama_cloud_api_key_2: Option<SecretString>,
    pub ollama_cloud_model_fast: String,
    pub ollama_cloud_model_deep: String,
}

impl std::fmt::Debug for Config {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("Config")
            .field("env", &self.env)
            .field("supabase_url", &self.supabase_url)
            .field("supabase_key", &self.supabase_key)
            .field("supabase_jwt_secret", &self.supabase_jwt_secret)
            .field("bind_addr", &self.bind_addr)
            .field("cors_origins", &self.cors_origins)
            .field("ollama_cloud_base_url", &self.ollama_cloud_base_url)
            .field("ollama_cloud_api_key", &self.ollama_cloud_api_key)
            .field("ollama_cloud_api_key_2", &self.ollama_cloud_api_key_2)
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

struct SupabaseCfg {
    url: String,
    key: SecretString,
    jwt_secret: SecretString,
}

struct OllamaCfg {
    base_url: String,
    api_key: Option<SecretString>,
    api_key_2: Option<SecretString>,
    model_fast: String,
    model_deep: String,
}

impl Config {
    /// Load from process environment.
    ///
    /// Does **not** call `dotenvy::dotenv()` — `main` owns a single load so tests and
    /// libraries do not fight over `.env` side effects.
    ///
    /// When `ENV=production` (or `prod`), Supabase URL/key/JWT secret are required
    /// and placeholders are rejected. Ollama primary key is required in production.
    pub fn from_env() -> Result<Self> {
        let env = resolve_environment()?;
        let supabase = load_supabase_cfg(env)?;
        let ollama = load_ollama_cfg(env)?;
        let bind_addr = env_or("BIND_ADDR", DEV_BIND_ADDR);
        let cors_origins = parse_cors_origins(std::env::var("CORS_ORIGINS").ok().as_deref(), env)?;

        Ok(Self {
            env,
            supabase_url: supabase.url,
            supabase_key: supabase.key,
            supabase_jwt_secret: supabase.jwt_secret,
            bind_addr,
            cors_origins,
            ollama_cloud_base_url: ollama.base_url,
            ollama_cloud_api_key: ollama.api_key,
            ollama_cloud_api_key_2: ollama.api_key_2,
            ollama_cloud_model_fast: ollama.model_fast,
            ollama_cloud_model_deep: ollama.model_deep,
        })
    }

    /// True when URL/key look intentionally set (not empty / not placeholder key).
    pub fn supabase_configured(&self) -> bool {
        let url = self.supabase_url.trim();
        let key = self.supabase_key.expose().trim();
        !url.is_empty() && !key.is_empty() && !is_placeholder_key(key)
    }

    /// Whether a usable primary Ollama Cloud key is present (never logs the value).
    pub fn ollama_configured(&self) -> bool {
        self.ollama_cloud_api_key
            .as_ref()
            .map(|k| !is_placeholder_ollama_key(k.expose()))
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

fn resolve_environment() -> Result<Environment> {
    Environment::from_env_value(
        &std::env::var("ENV")
            .or_else(|_| std::env::var("APP_ENV"))
            .unwrap_or_else(|_| "development".into()),
    )
}

fn load_supabase_cfg(env: Environment) -> Result<SupabaseCfg> {
    match env {
        Environment::Production => load_supabase_production(),
        Environment::Development | Environment::Test => Ok(SupabaseCfg {
            url: env_or("SUPABASE_URL", DEV_SUPABASE_URL),
            key: SecretString::new(env_or("SUPABASE_KEY", DEV_SUPABASE_KEY)),
            jwt_secret: SecretString::new(env_or("SUPABASE_JWT_SECRET", DEV_JWT_SECRET)),
        }),
    }
}

fn load_supabase_production() -> Result<SupabaseCfg> {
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
    Ok(SupabaseCfg {
        url,
        key: SecretString::new(key),
        jwt_secret: SecretString::new(jwt_secret),
    })
}

fn load_ollama_cfg(env: Environment) -> Result<OllamaCfg> {
    let api_key = optional_secret("OLLAMA_CLOUD_API_KEY");
    if env.is_production() {
        match &api_key {
            None => bail!("OLLAMA_CLOUD_API_KEY is required when ENV=production"),
            Some(k) if is_placeholder_ollama_key(k.expose()) => {
                bail!("OLLAMA_CLOUD_API_KEY looks like a placeholder when ENV=production")
            }
            _ => {}
        }
    }
    Ok(OllamaCfg {
        base_url: env_or("OLLAMA_CLOUD_BASE_URL", DEV_OLLAMA_BASE),
        api_key,
        api_key_2: optional_secret("OLLAMA_CLOUD_API_KEY_2"),
        model_fast: env_or("OLLAMA_CLOUD_MODEL_FAST", DEV_OLLAMA_MODEL_FAST),
        model_deep: env_or("OLLAMA_CLOUD_MODEL_DEEP", DEV_OLLAMA_MODEL_DEEP),
    })
}

fn require_nonempty(key: &str) -> Result<String> {
    let value =
        std::env::var(key).with_context(|| format!("{key} is required when ENV=production"))?;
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

fn optional_secret(key: &str) -> Option<SecretString> {
    std::env::var(key)
        .ok()
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty() && !is_placeholder_ollama_key(v))
        .map(SecretString::new)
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

/// Parse `CORS_ORIGINS`. Invalid entries fail startup (never silently dropped).
/// Empty allow-list is rejected in production; warned loudly otherwise.
fn parse_cors_origins(raw: Option<&str>, env: Environment) -> Result<Vec<String>> {
    let origins = match raw {
        Some(s) if !s.trim().is_empty() => {
            let mut out = Vec::new();
            for part in s.split(',') {
                let origin = part.trim();
                if origin.is_empty() {
                    continue;
                }
                validate_cors_origin(origin)?;
                out.push(origin.to_string());
            }
            out
        }
        _ => default_cors_origins(),
    };

    if origins.is_empty() {
        if env.is_production() {
            bail!("CORS_ORIGINS produced an empty allow-list; set at least one valid origin");
        }
        tracing::error!(
            "CORS allow-list is empty — browsers will reject cross-origin requests. \
             Set CORS_ORIGINS to a comma-separated list of origins."
        );
    }

    Ok(origins)
}

fn validate_cors_origin(origin: &str) -> Result<()> {
    HeaderValue::from_str(origin).map_err(|e| {
        anyhow::anyhow!("invalid CORS origin `{origin}` (must be a valid HTTP header value): {e}")
    })?;
    // Require an absolute http(s) origin shape so typos fail early.
    if !(origin.starts_with("http://") || origin.starts_with("https://")) {
        bail!("invalid CORS origin `{origin}`; must start with http:// or https://");
    }
    Ok(())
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
        assert!(!is_placeholder_key(
            "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.example"
        ));
        assert!(!is_placeholder_url("https://abcd.supabase.co"));
        assert!(is_placeholder_ollama_key("your-ollama-cloud-api-key"));
    }

    #[test]
    fn env_allow_list() {
        assert_eq!(
            Environment::from_env_value("development").unwrap(),
            Environment::Development
        );
        assert!(Environment::from_env_value("DEV").is_err());
        assert_eq!(
            Environment::from_env_value("production").unwrap(),
            Environment::Production
        );
        assert_eq!(
            Environment::from_env_value("prod").unwrap(),
            Environment::Production
        );
        assert_eq!(
            Environment::from_env_value("test").unwrap(),
            Environment::Test
        );
        assert_eq!(
            Environment::from_env_value("").unwrap(),
            Environment::Development
        );
        assert!(Environment::from_env_value("staging").is_err());
        assert!(Environment::from_env_value("Production").is_err());
    }

    #[test]
    fn secret_debug_redacts() {
        let s = SecretString::new("super-secret");
        assert_eq!(format!("{s:?}"), "[REDACTED]");
        assert_eq!(s.expose(), "super-secret");
    }

    #[test]
    fn cors_defaults_when_unset() {
        let origins = parse_cors_origins(None, Environment::Development).unwrap();
        assert!(origins.iter().any(|o| o.contains("localhost:3000")));
    }

    #[test]
    fn cors_parses_csv() {
        let origins = parse_cors_origins(
            Some("https://app.example.com, http://localhost:4000"),
            Environment::Development,
        )
        .unwrap();
        assert_eq!(
            origins,
            vec!["https://app.example.com", "http://localhost:4000"]
        );
    }

    #[test]
    fn cors_rejects_invalid_origin() {
        let err = parse_cors_origins(
            Some("not a url, https://ok.example"),
            Environment::Development,
        )
        .unwrap_err();
        assert!(err.to_string().contains("invalid CORS origin"));
    }

    #[test]
    fn cors_empty_fails_in_production() {
        // Valid parse of empty parts only → empty list
        let err = parse_cors_origins(Some(" , , "), Environment::Production).unwrap_err();
        assert!(err.to_string().contains("empty allow-list"));
    }
}
