//! Smoke tests for the axum surface (no live Supabase/Ollama required).

use axum::body::Body;
use axum::http::{Request, StatusCode};
use horsegpt_api::{config::Environment, db, routes, AppState, Config};
use http_body_util::BodyExt;
use tower::ServiceExt;

fn test_config() -> Config {
    Config {
        env: Environment::Development,
        supabase_url: "http://127.0.0.1:54321".into(),
        supabase_key: "anon-key-placeholder".into(),
        supabase_jwt_secret: "test-jwt-secret-for-smoke-tests-only-32b".into(),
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
    let app = routes::build_router(test_state());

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
    assert_eq!(json["env"], "development");
    assert_eq!(json["supabase_configured"], false);
    assert_eq!(json["ollama_configured"], false);
}

#[tokio::test]
async fn protected_routes_reject_missing_token() {
    let app = routes::build_router(test_state());

    for uri in ["/api/profiles/me", "/api/horses?org_id=00000000-0000-0000-0000-000000000001", "/api/chat"]
    {
        let method = if uri == "/api/chat" { "POST" } else { "GET" };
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
    let app = routes::build_router(test_state());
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
