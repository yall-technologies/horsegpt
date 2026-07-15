//! Cross-tenant RLS isolation — runs as Postgres role `authenticated` (never service_role alone).
//!
//! Required env: `RLS_DATABASE_URL` (or `DATABASE_URL`) pointing at a DB with:
//!   1. `ci/auth_schema_stub.sql` applied
//!   2. all `migrations/NNNN_*.sql` applied via `scripts/migrate-up.sh`
//!   3. `ci/post_migrate_grants.sql` applied
//!
//! CI sets this after ephemeral Postgres migrate. Locally:
//!   AUTH_STUB=1 DATABASE_URL=... ./scripts/migrate-up.sh
//!   psql "$DATABASE_URL" -f ci/post_migrate_grants.sql
//!   RLS_DATABASE_URL=... cargo test --test rls_isolation
//!
//! Acceptance (MASTER-PRD-AUDIT-FIXES P0-1/2/3 + Epic 0):
//!   a. user B cannot insert self into A's org (any role)
//!   b. profile insert/update with status='verified' fails
//!   c. anon/other-org cannot select facts/auth_user_id of A's profile
//!   d. cross-org select on horses/conversations/messages = zero rows

use std::env;
use tokio_postgres::{Client, Error as PgError, NoTls};
use uuid::Uuid;

fn database_url() -> Option<String> {
    let url = env::var("RLS_DATABASE_URL")
        .ok()
        .or_else(|| env::var("DATABASE_URL").ok())
        .filter(|v| !v.is_empty());
    if url.is_none() && env::var("CI").is_ok() {
        panic!("RLS_DATABASE_URL (or DATABASE_URL) is required in CI");
    }
    url
}

async fn connect() -> Client {
    let url = database_url().expect(
        "RLS_DATABASE_URL (or DATABASE_URL) required — CI ephemeral Postgres or local migrate-up",
    );
    let (client, connection) = tokio_postgres::connect(&url, NoTls)
        .await
        .expect("connect postgres");
    tokio::spawn(async move {
        if let Err(e) = connection.await {
            eprintln!("postgres connection error: {e}");
        }
    });
    client
}

async fn as_user(client: &Client, user_id: Uuid) -> Result<(), PgError> {
    client.batch_execute("reset role;").await?;
    client
        .execute(
            "select set_config('request.jwt.claim.sub', $1, false)",
            &[&user_id.to_string()],
        )
        .await?;
    client.batch_execute("set role authenticated;").await?;
    Ok(())
}

async fn as_anon(client: &Client) -> Result<(), PgError> {
    client.batch_execute("reset role;").await?;
    client
        .batch_execute("select set_config('request.jwt.claim.sub', '', false);")
        .await?;
    client.batch_execute("set role anon;").await?;
    Ok(())
}

async fn as_owner(client: &Client) -> Result<(), PgError> {
    client.batch_execute("reset role;").await?;
    Ok(())
}

async fn seed_auth_user(client: &Client, id: Uuid) -> Result<(), PgError> {
    as_owner(client).await?;
    client
        .execute(
            "insert into auth.users (id) values ($1) on conflict (id) do nothing",
            &[&id],
        )
        .await?;
    Ok(())
}

fn is_rls_or_policy_err(err: &PgError) -> bool {
    let s = err.to_string();
    // insufficient_privilege / check_violation / RLS denial variants
    s.contains("permission denied")
        || s.contains("new row violates row-level security")
        || s.contains("violates row-level security")
        || s.contains("row-level security policy")
        || s.contains("check constraint")
        || err
            .code()
            .map(|c| c.code() == "42501" || c.code() == "23514")
            .unwrap_or(false)
}

#[tokio::test]
async fn user_b_cannot_insert_self_into_user_a_org_any_role() {
    if database_url().is_none() {
        eprintln!("skip: no RLS_DATABASE_URL");
        return;
    }
    let client = connect().await;
    let user_a = Uuid::new_v4();
    let user_b = Uuid::new_v4();
    seed_auth_user(&client, user_a).await.expect("seed a");
    seed_auth_user(&client, user_b).await.expect("seed b");

    as_user(&client, user_a).await.expect("as a");
    let org_row = client
        .query_one("select id from public.create_org($1)", &[&"iso-org-a"])
        .await
        .expect("create_org a");
    let org_id: Uuid = org_row.get(0);

    as_user(&client, user_b).await.expect("as b");
    for role in ["owner", "admin", "member", "viewer"] {
        let res = client
            .execute(
                "insert into public.org_members (org_id, user_id, role) values ($1, $2, $3)",
                &[&org_id, &user_b, &role],
            )
            .await;
        assert!(
            res.is_err() && is_rls_or_policy_err(res.as_ref().unwrap_err()),
            "P0-1 FAIL: B joined A org as {role}: {res:?}"
        );
    }
}

#[tokio::test]
async fn profile_insert_update_verified_status_fails() {
    if database_url().is_none() {
        eprintln!("skip: no RLS_DATABASE_URL");
        return;
    }
    let client = connect().await;
    let user_a = Uuid::new_v4();
    seed_auth_user(&client, user_a).await.expect("seed a");

    as_user(&client, user_a).await.expect("as a");
    let slug = format!("u-{}", &user_a.to_string()[..8]);

    let insert_verified = client
        .execute(
            "insert into public.profiles (kind, status, slug, display_name, auth_user_id)
             values ('person', 'verified', $1, 'Evil', $2)",
            &[&slug, &user_a],
        )
        .await;
    assert!(
        insert_verified.is_err() && is_rls_or_policy_err(insert_verified.as_ref().unwrap_err()),
        "P0-2 FAIL: insert verified succeeded: {insert_verified:?}"
    );

    client
        .execute(
            "insert into public.profiles (kind, status, slug, display_name, auth_user_id)
             values ('person', 'claimed', $1, 'Ok', $2)",
            &[&slug, &user_a],
        )
        .await
        .expect("insert claimed profile");

    let update_verified = client
        .execute(
            "update public.profiles set status = 'verified' where auth_user_id = $1",
            &[&user_a],
        )
        .await;
    // RLS WITH CHECK failure may surface as error or 0 rows depending on PG; both deny verified.
    match update_verified {
        Ok(n) => assert_eq!(n, 0, "P0-2 FAIL: update to verified affected {n} rows"),
        Err(e) => assert!(is_rls_or_policy_err(&e), "P0-2 unexpected err: {e}"),
    }

    let status: String = client
        .query_one(
            "select status::text from public.profiles where auth_user_id = $1",
            &[&user_a],
        )
        .await
        .expect("read status")
        .get(0);
    assert_eq!(status, "claimed", "P0-2 FAIL: status became {status}");
}

#[tokio::test]
async fn anon_and_other_org_cannot_read_profile_facts_or_auth_user_id() {
    if database_url().is_none() {
        eprintln!("skip: no RLS_DATABASE_URL");
        return;
    }
    let client = connect().await;
    let user_a = Uuid::new_v4();
    let user_b = Uuid::new_v4();
    seed_auth_user(&client, user_a).await.expect("seed a");
    seed_auth_user(&client, user_b).await.expect("seed b");

    as_user(&client, user_a).await.expect("as a");
    let slug = format!("pub-{}", &user_a.to_string()[..8]);
    client
        .execute(
            "insert into public.profiles (kind, status, slug, display_name, auth_user_id, facts)
             values ('person', 'claimed', $1, 'A', $2, '{\"secret\":true}'::jsonb)",
            &[&slug, &user_a],
        )
        .await
        .expect("insert profile");

    // Other authenticated user (no membership) — base table must yield zero sensitive rows.
    as_user(&client, user_b).await.expect("as b");
    let leaked = client
        .query(
            "select facts, auth_user_id from public.profiles where slug = $1",
            &[&slug],
        )
        .await
        .expect("select as b");
    assert!(
        leaked.is_empty(),
        "P0-3 FAIL: B saw {} profiles row(s) with facts/auth_user_id",
        leaked.len()
    );

    // Anon: same on base table
    as_anon(&client).await.expect("as anon");
    let anon_rows = client
        .query(
            "select facts, auth_user_id from public.profiles where slug = $1",
            &[&slug],
        )
        .await
        .expect("select as anon");
    assert!(
        anon_rows.is_empty(),
        "P0-3 FAIL: anon saw base profiles columns"
    );

    // Public view is allowed but must not expose facts/auth_user_id columns.
    let pub_cols: Vec<String> = client
        .query(
            "select column_name::text from information_schema.columns
             where table_schema = 'public' and table_name = 'profiles_public'",
            &[],
        )
        .await
        .expect("columns")
        .into_iter()
        .map(|r| r.get(0))
        .collect();
    assert!(
        !pub_cols.iter().any(|c| c == "facts" || c == "auth_user_id"),
        "P0-3 FAIL: profiles_public exposes {pub_cols:?}"
    );
}

#[tokio::test]
async fn cross_org_select_horses_conversations_messages_is_empty() {
    if database_url().is_none() {
        eprintln!("skip: no RLS_DATABASE_URL");
        return;
    }
    let client = connect().await;
    let user_a = Uuid::new_v4();
    let user_b = Uuid::new_v4();
    seed_auth_user(&client, user_a).await.expect("seed a");
    seed_auth_user(&client, user_b).await.expect("seed b");

    as_user(&client, user_a).await.expect("as a");
    let org_a: Uuid = client
        .query_one("select id from public.create_org($1)", &[&"ranch-a"])
        .await
        .expect("org a")
        .get(0);

    let horse_id: Uuid = client
        .query_one(
            "insert into public.horses (org_id, name, visibility)
             values ($1, 'Secret Horse', 'org') returning id",
            &[&org_a],
        )
        .await
        .expect("horse")
        .get(0);

    let conv_id: Uuid = client
        .query_one(
            "insert into public.conversations (org_id, user_id, title)
             values ($1, $2, 'private') returning id",
            &[&org_a, &user_a],
        )
        .await
        .expect("conversation")
        .get(0);

    client
        .execute(
            "insert into public.messages (org_id, conversation_id, role, content)
             values ($1, $2, 'user', 'secret note')",
            &[&org_a, &conv_id],
        )
        .await
        .expect("message");

    as_user(&client, user_b).await.expect("as b");
    // B creates own org so they are a valid authenticated writer elsewhere
    let _org_b: Uuid = client
        .query_one("select id from public.create_org($1)", &[&"ranch-b"])
        .await
        .expect("org b")
        .get(0);

    let horses = client
        .query("select id from public.horses where id = $1", &[&horse_id])
        .await
        .expect("horses");
    assert!(horses.is_empty(), "cross-org horse visible to B");

    let convs = client
        .query(
            "select id from public.conversations where id = $1",
            &[&conv_id],
        )
        .await
        .expect("conversations");
    assert!(convs.is_empty(), "cross-org conversation visible to B");

    let msgs = client
        .query(
            "select id from public.messages where conversation_id = $1",
            &[&conv_id],
        )
        .await
        .expect("messages");
    assert!(msgs.is_empty(), "cross-org message visible to B");
}
