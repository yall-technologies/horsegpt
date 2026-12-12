//! Smoke tests for the axum surface (no live Supabase/Ollama required).

use axum::body::Body;
use axum::http::{Request, StatusCode};
use horsegpt_api::{config::Environment, config::SecretString, db, routes, AppState, Config};
use http_body_util::BodyExt;
use jsonwebtoken::{encode, Algorithm, EncodingKey, Header};
use serde::Serialize;
use tower::ServiceExt;
use uuid::Uuid;

fn test_config() -> Config {
    Config {
        env: Environment::Development,
        supabase_url: "http://127.0.0.1:54321".into(),
        supabase_key: SecretString::new("anon-key-placeholder"),
        supabase_jwt_secret: SecretString::new("test-jwt-secret-for-smoke-tests-only-32b"),
        bind_addr: "127.0.0.1:0".into(),
        cors_origins: vec!["http://localhost:3000".into()],
        ollama_cloud_base_url: "https://ollama.com/v1".into(),
        ollama_cloud_api_key: None,
        ollama_cloud_api_key_2: None,
        ollama_cloud_model_fast: "llama3.2".into(),
        ollama_cloud_model_deep: "qwen2.5:14b".into(),
    }
}

fn test_state() -> AppState {
    let config = test_config();
    let db = db::create_client(&config).expect("supabase client");
    AppState::new(config, db).expect("app state")
}

#[tokio::test]
async fn health_returns_ok_json() {
    let app = routes::build_router(test_state()).expect("router");

    let response = app
        .oneshot(
            Request::builder()
                .uri("/health")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    assert!(response.headers().get("x-request-id").is_some());

    let bytes = response.into_body().collect().await.unwrap().to_bytes();
    let json: serde_json::Value = serde_json::from_slice(&bytes).unwrap();
    assert_eq!(json["status"], "ok");
    assert_eq!(json["service"], "horsegpt-api");
    assert_eq!(json["version"], env!("CARGO_PKG_VERSION"));
    // Public liveness must not disclose env / key configuration.
    assert!(json.get("env").is_none());
    assert!(json.get("supabase_configured").is_none());
    assert!(json.get("ollama_configured").is_none());
}

#[tokio::test]
async fn request_id_rejects_non_uuid_and_echoes_valid() {
    let app = routes::build_router(test_state()).expect("router");

    let bad = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/health")
                .header("x-request-id", "attacker-controlled; drop")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    let regenerated = bad.headers().get("x-request-id").unwrap().to_str().unwrap();
    assert!(Uuid::parse_str(regenerated).is_ok());
    assert_ne!(regenerated, "attacker-controlled; drop");

    let id = "550e8400-e29b-41d4-a716-446655440000";
    let good = app
        .oneshot(
            Request::builder()
                .uri("/health")
                .header("x-request-id", id)
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(
        good.headers()
            .get("x-request-id")
            .unwrap()
            .to_str()
            .unwrap(),
        id
    );
}

#[tokio::test]
async fn protected_routes_reject_missing_token() {
    let app = routes::build_router(test_state()).expect("router");

    for uri in [
        "/health/ready",
        "/v1/profiles/me",
        "/v1/horses?org_id=00000000-0000-0000-0000-000000000001",
        "/v1/chat",
    ] {
        let method = if uri == "/v1/chat" { "POST" } else { "GET" };
        let response = app
            .clone()
            .oneshot(
                Request::builder()
                    .method(method)
                    .uri(uri)
                    .header("content-type", "application/json")
                    .body(if method == "POST" {
                        Body::from(r#"{"message":"hi"}"#)
                    } else {
                        Body::empty()
                    })
                    .unwrap(),
            )
            .await
            .unwrap();

        assert_eq!(
            response.status(),
            StatusCode::UNAUTHORIZED,
            "expected 401 for {uri}"
        );
    }
}

#[tokio::test]
async fn health_stays_public_without_auth() {
    let app = routes::build_router(test_state()).expect("router");
    let response = app
        .oneshot(
            Request::builder()
                .uri("/health")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
}

#[derive(Serialize)]
struct SmokeClaims {
    sub: String,
    exp: usize,
    aud: String,
    role: String,
}

fn mint_bearer(secret: &str) -> String {
    let claims = SmokeClaims {
        sub: Uuid::new_v4().to_string(),
        exp: (chrono::Utc::now().timestamp() as usize) + 3600,
        aud: "authenticated".into(),
        role: "authenticated".into(),
    };
    encode(
        &Header::new(Algorithm::HS256),
        &claims,
        &EncodingKey::from_secret(secret.as_bytes()),
    )
    .expect("mint jwt")
}

/// Auth works and the chat route is wired; without an Ollama key → **503** (P1-4).
#[tokio::test]
async fn chat_authed_without_ollama_key_returns_503() {
    let config = test_config();
    let secret = config.supabase_jwt_secret.expose().to_owned();
    let app = routes::build_router(test_state()).expect("router");
    let token = mint_bearer(&secret);

    let response = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/v1/chat")
                .header("authorization", format!("Bearer {token}"))
                .header("content-type", "application/json")
                .body(Body::from(
                    r#"{"message":"hello from smoke","org_id":"00000000-0000-0000-0000-000000000001"}"#,
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::SERVICE_UNAVAILABLE);
    let bytes = response.into_body().collect().await.unwrap().to_bytes();
    let json: serde_json::Value = serde_json::from_slice(&bytes).unwrap();
    assert_eq!(json["error"], "LLM not configured");
}

/// P0-4: free-form `model` / `key` rejected (deny_unknown_fields).
#[tokio::test]
async fn chat_rejects_client_model_and_key_fields() {
    let secret = test_config().supabase_jwt_secret.expose().to_owned();
    let app = routes::build_router(test_state()).expect("router");
    let token = mint_bearer(&secret);

    for body in [
        r#"{"message":"hi","org_id":"00000000-0000-0000-0000-000000000001","model":"gpt-expensive"}"#,
        r#"{"message":"hi","org_id":"00000000-0000-0000-0000-000000000001","key":"secondary"}"#,
    ] {
        let response = app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/v1/chat")
                    .header("authorization", format!("Bearer {token}"))
                    .header("content-type", "application/json")
                    .body(Body::from(body))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(
            response.status(),
            StatusCode::UNPROCESSABLE_ENTITY,
            "body={body}"
        );
    }
}

/// P0-4: oversize message → 400.
#[tokio::test]
async fn chat_rejects_oversize_message() {
    let secret = test_config().supabase_jwt_secret.expose().to_owned();
    let app = routes::build_router(test_state()).expect("router");
    let token = mint_bearer(&secret);
    let huge = "x".repeat(9000);
    let body = format!(r#"{{"message":"{huge}","org_id":"00000000-0000-0000-0000-000000000001"}}"#);

    let response = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/v1/chat")
                .header("authorization", format!("Bearer {token}"))
                .header("content-type", "application/json")
                .body(Body::from(body))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
}
