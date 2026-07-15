//! Cross-tenant RLS isolation — requires live Supabase with 0002 applied.
//!
//! Setup:
//! 1. Apply `backend/migrations/001_initial.sql` then `0002_rls_hardening.sql`
//! 2. Create two Auth users; mint access tokens (not the JWT secret)
//! 3. Export:
//!    `TEST_SUPABASE_URL`, `TEST_SUPABASE_ANON_KEY`,
//!    `TEST_USER_A_JWT`, `TEST_USER_B_JWT`, `TEST_USER_B_ID` (uuid sub)
//! 4. Run: `cargo test --test rls_isolation -- --ignored --nocapture`
//!
//! PRD P0-1 acceptance: user B cannot join A's org as owner.

use jsonwebtoken::{decode, Algorithm, DecodingKey, Validation};
use serde::Deserialize;
use std::env;

fn env_ready() -> bool {
    ["TEST_SUPABASE_URL", "TEST_USER_A_JWT", "TEST_USER_B_JWT"]
        .iter()
        .all(|k| env::var(k).ok().filter(|v| !v.is_empty()).is_some())
}

#[derive(Debug, Deserialize)]
struct SubClaims {
    sub: String,
}

fn sub_from_jwt(token: &str) -> String {
    let mut validation = Validation::new(Algorithm::HS256);
    validation.insecure_disable_signature_validation();
    validation.validate_exp = false;
    validation.validate_aud = false;
    decode::<SubClaims>(token, &DecodingKey::from_secret(&[]), &validation)
        .expect("decode jwt sub")
        .claims
        .sub
}

#[tokio::test]
#[ignore = "requires live Supabase + TEST_USER_*_JWT — see module docs (P0-1 / database-rules §2.6)"]
async fn user_b_cannot_bootstrap_into_user_a_org() {
    assert!(
        env_ready(),
        "set TEST_SUPABASE_URL, TEST_USER_A_JWT, TEST_USER_B_JWT"
    );

    let base = env::var("TEST_SUPABASE_URL")
        .unwrap()
        .trim_end_matches('/')
        .to_owned();
    let anon = env::var("TEST_SUPABASE_ANON_KEY").unwrap_or_default();
    let token_a = env::var("TEST_USER_A_JWT").unwrap();
    let token_b = env::var("TEST_USER_B_JWT").unwrap();
    let user_b = env::var("TEST_USER_B_ID").unwrap_or_else(|_| sub_from_jwt(&token_b));
    let http = reqwest::Client::new();

    let create = http
        .post(format!("{base}/rest/v1/rpc/create_org"))
        .header("apikey", &anon)
        .header("Authorization", format!("Bearer {token_a}"))
        .header("Content-Type", "application/json")
        .json(&serde_json::json!({ "p_name": format!("iso-{}", uuid::Uuid::new_v4()) }))
        .send()
        .await
        .expect("create_org");
    assert!(
        create.status().is_success(),
        "create_org failed: {}",
        create.text().await.unwrap_or_default()
    );
    let org: serde_json::Value = create.json().await.expect("org json");
    let org_id = org["id"].as_str().expect("org id");

    let evil = http
        .post(format!("{base}/rest/v1/org_members"))
        .header("apikey", &anon)
        .header("Authorization", format!("Bearer {token_b}"))
        .header("Content-Type", "application/json")
        .header("Prefer", "return=minimal")
        .json(&serde_json::json!({
            "org_id": org_id,
            "user_id": user_b,
            "role": "owner"
        }))
        .send()
        .await
        .expect("evil insert");

    assert!(
        !evil.status().is_success(),
        "P0-1 FAIL: user B joined user A org as owner (status {})",
        evil.status()
    );
}
