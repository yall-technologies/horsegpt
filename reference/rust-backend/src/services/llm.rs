//! Ollama Cloud chat via OpenAI-compatible `/v1/chat/completions`.

use crate::config::{Config, SecretString};
use crate::error::AppError;
use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::time::Duration;

const DEFAULT_SYSTEM: &str =
    "You are HorseGPT, a practical assistant for equine and agricultural questions. \
     Be concise, accurate, and note uncertainty. Not a substitute for a veterinarian.";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ModelTier {
    Fast,
    Deep,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ApiKeySlot {
    Primary,
    Secondary,
}

#[derive(Clone)]
pub struct LlmService {
    http: Client,
    base_url: String,
    primary_key: SecretString,
    secondary_key: Option<SecretString>,
    model_fast: String,
    model_deep: String,
}

#[derive(Debug, Clone, Serialize)]
struct ChatCompletionRequest<'a> {
    model: &'a str,
    messages: Vec<ChatMessage<'a>>,
    stream: bool,
}

#[derive(Debug, Clone, Serialize)]
struct ChatMessage<'a> {
    role: &'a str,
    content: &'a str,
}

#[derive(Debug, Deserialize)]
struct ChatCompletionResponse {
    choices: Vec<Choice>,
    #[serde(default)]
    model: Option<String>,
}

#[derive(Debug, Deserialize)]
struct Choice {
    message: ResponseMessage,
}

#[derive(Debug, Deserialize)]
struct ResponseMessage {
    content: String,
}

#[derive(Debug, Clone)]
pub struct ChatResult {
    pub content: String,
    pub model: String,
}

impl LlmService {
    /// Fail fast if primary `OLLAMA_CLOUD_API_KEY` is missing/placeholder.
    pub fn from_config(config: &Config) -> Result<Self, AppError> {
        let primary = config
            .ollama_cloud_api_key
            .as_ref()
            .filter(|k| !k.expose().trim().is_empty())
            .cloned()
            .ok_or_else(|| {
                AppError::Internal(
                    "OLLAMA_CLOUD_API_KEY is required to create the LLM client".into(),
                )
            })?;

        let http = Client::builder()
            .timeout(Duration::from_secs(60))
            .use_rustls_tls()
            .build()
            .map_err(|e| AppError::Internal(format!("llm http client: {e}")))?;

        Ok(Self {
            http,
            base_url: config
                .ollama_cloud_base_url
                .trim_end_matches('/')
                .to_owned(),
            primary_key: primary,
            secondary_key: config.ollama_cloud_api_key_2.clone(),
            model_fast: config.ollama_cloud_model_fast.clone(),
            model_deep: config.ollama_cloud_model_deep.clone(),
        })
    }

    pub fn resolve_model(&self, requested: Option<&str>, tier: ModelTier) -> String {
        if let Some(m) = requested.map(str::trim).filter(|s| !s.is_empty()) {
            return m.to_owned();
        }
        match tier {
            ModelTier::Fast => self.model_fast.clone(),
            ModelTier::Deep => self.model_deep.clone(),
        }
    }

    /// Chat with an explicit message list (system + history + user).
    pub async fn chat_messages(
        &self,
        messages: &[(&str, &str)],
        model: Option<&str>,
        tier: ModelTier,
        key_slot: ApiKeySlot,
    ) -> Result<ChatResult, AppError> {
        if messages.is_empty() {
            return Err(AppError::BadRequest("messages must not be empty".into()));
        }
        let api_key = self.api_key(key_slot)?;
        let model_name = self.resolve_model(model, tier);
        let url = format!("{}/chat/completions", self.base_url);

        let body = ChatCompletionRequest {
            model: &model_name,
            messages: messages
                .iter()
                .map(|(role, content)| ChatMessage { role, content })
                .collect(),
            stream: false,
        };

        let response = self
            .http
            .post(&url)
            .header("Authorization", format!("Bearer {api_key}"))
            .header("Content-Type", "application/json")
            .json(&body)
            .send()
            .await
            .map_err(|e| AppError::Internal(format!("ollama request failed: {e}")))?;

        let status = response.status();
        let text = response
            .text()
            .await
            .map_err(|e| AppError::Internal(format!("ollama body: {e}")))?;

        if !status.is_success() {
            return Err(map_ollama_status(status.as_u16(), &text));
        }

        let parsed: ChatCompletionResponse = serde_json::from_str(&text)
            .map_err(|e| AppError::Internal(format!("ollama decode: {e}")))?;

        let content = parsed
            .choices
            .into_iter()
            .next()
            .map(|c| c.message.content)
            .filter(|s| !s.is_empty())
            .ok_or_else(|| AppError::Internal("ollama returned no choices".into()))?;

        Ok(ChatResult {
            content,
            model: parsed.model.unwrap_or(model_name),
        })
    }

    /// Chat with selectable model and API key slot.
    pub async fn chat(
        &self,
        user_message: &str,
        model: Option<&str>,
        tier: ModelTier,
        key_slot: ApiKeySlot,
    ) -> Result<ChatResult, AppError> {
        let message = user_message.trim();
        if message.is_empty() {
            return Err(AppError::BadRequest("message must not be empty".into()));
        }

        self.chat_messages(
            &[("system", DEFAULT_SYSTEM), ("user", message)],
            model,
            tier,
            key_slot,
        )
        .await
    }

    fn api_key(&self, slot: ApiKeySlot) -> Result<&str, AppError> {
        match slot {
            ApiKeySlot::Primary => Ok(self.primary_key.expose()),
            ApiKeySlot::Secondary => {
                self.secondary_key
                    .as_ref()
                    .map(|k| k.expose())
                    .ok_or_else(|| {
                        AppError::BadRequest("OLLAMA_CLOUD_API_KEY_2 is not configured".into())
                    })
            }
        }
    }
}

fn map_ollama_status(code: u16, body: &str) -> AppError {
    // P1-4: upstream auth ≠ caller JWT; 429 → RateLimited; 5xx → BadGateway.
    let snippet = crate::util::truncate_chars(body, 200);
    match code {
        401 | 403 => AppError::BadGateway("llm provider auth failed".into()),
        400 | 404 | 422 => AppError::BadRequest("llm rejected request".into()),
        429 => AppError::RateLimited,
        500..=599 => AppError::BadGateway(format!("llm upstream {code}")),
        _ => {
            tracing::error!(code, snippet = %snippet, "unexpected llm status");
            AppError::BadGateway(format!("llm upstream {code}"))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn service() -> LlmService {
        LlmService {
            http: Client::new(),
            base_url: "https://ollama.com/v1".into(),
            primary_key: "test-key".into(),
            secondary_key: Some("test-key-2".into()),
            model_fast: "llama3.2".into(),
            model_deep: "qwen2.5:14b".into(),
        }
    }

    #[test]
    fn resolve_model_prefers_explicit() {
        let svc = service();
        assert_eq!(
            svc.resolve_model(Some("custom-model"), ModelTier::Fast),
            "custom-model"
        );
    }

    #[test]
    fn resolve_model_uses_tier_defaults() {
        let svc = service();
        assert_eq!(svc.resolve_model(None, ModelTier::Fast), "llama3.2");
        assert_eq!(svc.resolve_model(Some(" "), ModelTier::Deep), "qwen2.5:14b");
    }

    #[tokio::test]
    async fn chat_rejects_empty_message_without_http() {
        let svc = service();
        let err = svc
            .chat("   ", None, ModelTier::Fast, ApiKeySlot::Primary)
            .await
            .expect_err("empty message");
        assert!(matches!(err, AppError::BadRequest(_)));
    }

    #[test]
    fn secondary_key_required_when_requested() {
        let svc = LlmService {
            secondary_key: None,
            ..service()
        };
        assert!(svc.api_key(ApiKeySlot::Secondary).is_err());
        assert_eq!(svc.api_key(ApiKeySlot::Primary).unwrap(), "test-key");
    }

    #[test]
    fn map_ollama_status_p1_4() {
        assert!(matches!(
            map_ollama_status(401, "nope"),
            AppError::BadGateway(_)
        ));
        assert!(matches!(
            map_ollama_status(429, "slow"),
            AppError::RateLimited
        ));
        assert!(matches!(
            map_ollama_status(503, "down"),
            AppError::BadGateway(_)
        ));
    }
}
