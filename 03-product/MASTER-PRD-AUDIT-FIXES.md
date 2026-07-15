# MASTER PRD — Backend Audit Fixes (v1)

**Date:** 2026-07-15
**Auditor:** Independent 10-pass audit (Claude) — compile-verified, test-verified, schema-verified
**Scope:** `backend/` crate @ working tree (post-`8f76719` uncommitted changes), `Supabase/schema.sql`, repo hygiene
**Authority:** `04-ops/database-rules.md`, `03-product/MASTER-CHECKLIST.md` (evidence rule applies — nothing below is "done" until evidenced)

---

## 0. Verified current state (evidence)

What was **independently verified**, not taken from chat claims:

| Check | Result |
|---|---|
| `cargo check` | ✅ PASSES (only after vendoring OpenSSL — see P1-1) |
| `cargo test` | ✅ 22/22 pass (17 unit + 5 integration) |
| Git commit `8f76719` | ✅ exists |
| GitHub remote | ❌ **none configured** (`git remote -v` empty) |
| Uncommitted work | ❌ **19 modified files + untracked `03-product/`** — the entire auth/CRUD/LLM implementation is not committed |
| `backend/.env` | ❌ does not exist — **Ollama integration has never run against a live key** |
| `migrations/` | ❌ empty (`.gitkeep` only) |
| `Supabase/RLS Policies/` | ❌ empty folder |
| CI (`.github/`) | ❌ none |
| `.env` gitignored | ✅ (root + backend), only `.env.example` tracked |
| Secrets in git | ✅ none found (scan clean) |

### Claims vs reality (from the status prompt)

| Claim | Reality |
|---|---|
| "First Git commit done" | True, but everything since (auth, repos, handlers, LLM) is **uncommitted** |
| "Push the full project to GitHub (if not already)" | **Not done** — no remote exists |
| "Auth middleware + basic CRUD routes" | Auth ✅. "CRUD" is **L+C only**: horses have list/create; profiles have `GET /me` only. No get-by-id route, no update, no delete, anywhere |
| "Ollama Cloud integration using your API keys via .env" | Code exists; **no `.env` present, never executed live** |
| "MASTER-CHECKLIST.md created and being maintained" | Exists but **untracked in git** and stale (see P3-3) |

---

## P0 — Security & correctness (fix before anything else)

### P0-1 · RLS privilege escalation: anyone can join any org as owner
**File:** `Supabase/schema.sql` — `org_members_insert_self_owner_bootstrap`
**Problem:** `WITH CHECK (user_id = (select auth.uid()))` constrains only `user_id`. Any authenticated user can `INSERT INTO org_members (org_id, user_id, role) VALUES (<any org>, auth.uid(), 'owner')` — full takeover of every tenant. This nullifies every other RLS policy (they all delegate to `is_org_member`/`is_org_writer`).
**Fix:** Split bootstrap from membership management:
1. Create orgs via a `security definer` RPC (`create_org(name)`) that inserts the org **and** the creator as `owner` atomically; drop the open insert policy on `orgs` too, or
2. Keep insert policy but require the org to have **zero members** (`not exists (select 1 from org_members m where m.org_id = org_id)`) AND `role = 'owner'`; add a separate owner/admin-gated policy for adding others.
**Acceptance:** Authed-user test: user B cannot insert self into user A's org (any role). Bootstrap flow still works. Test runs as `authenticated`, not service-role (database-rules §2.6).

### P0-2 · Users can self-issue `verified` status
**File:** `Supabase/schema.sql` — `profiles_insert_org_writer`, `profiles_update_owner`
**Problem:** No constraint on `status` at insert/update. Any user inserting/updating their own profile can set `status = 'verified'` (and arbitrary `claimed_by`). Verification is a trust signal; this forges it.
**Fix:** `WITH CHECK (status in ('ghost','claimed'))` on both policies (or a trigger blocking `verified`/`merged`/`suspended` transitions unless service-role). Same for `claimed_by` self-referencing rules.
**Acceptance:** Authed insert/update with `status='verified'` fails; service-role path documented for the verification flow.

### P0-3 · Public profile reads leak all columns (violates database-rules §2.7)
**File:** `Supabase/schema.sql` — `profiles_select_public_or_member`, `profiles_select_anon_public`
**Problem:** Any authed or anon user reads **every column** of every `ghost/claimed/verified` profile, including the full `facts` jsonb ("Private facts must fail closed" — your own rule). RLS is row-level; these need column control.
**Fix:** Public reads go through a view (e.g. `public.profiles_public`) exposing only `id, kind, status, slug, display_name, vertical` + explicitly whitelisted facts; or column-level `GRANT`s. API repositories stop using `select=*` (see P1-5) and name public columns.
**Acceptance:** Anon/other-org query cannot retrieve `facts`, `auth_user_id`, `claimed_by`, `owner_org_id` for profiles they don't own.

### P0-4 · Chat endpoint: client controls model + key slot; no abuse limits
**File:** `backend/src/handlers/chat.rs`, `backend/src/services/llm.rs`
**Problem:**
- `model` is an arbitrary client string forwarded to Ollama Cloud → anyone with a valid JWT can run your most expensive models (cost attack).
- `key` selects the billing key slot → internal infra leaked into the public API contract.
- No message length cap (only axum's 2 MB default), no per-user rate limit → unbounded spend.
**Fix:** Remove `key` from the request schema (server policy decides failover). Replace free-form `model` with the `tier` enum only, resolved against a server-side allow-list. Cap `message` length (e.g. 8 KB). Add `tower_governor` (or equivalent) per-user rate limiting on `/api/chat`.
**Acceptance:** Request with `model` or `key` fields is rejected or ignored (documented); >cap message → 400; >N req/min per user → 429.

### P0-5 · UTF-8 panic in PostgREST error truncation
**File:** `backend/src/repositories/rest.rs` — `truncate()`
**Problem:** `&s[..max]` byte-slices at a fixed index; panics if index splits a multibyte char. PostgREST error bodies echo user data (horse names — "Épona", "Señorita" — this is an equine platform, accents are guaranteed). A crafted or accidental error body panics the handler task. `llm.rs::truncate` is already char-safe; this one isn't.
**Fix:** Use the char-based implementation in both places — extract one shared `truncate` into a util module.
**Acceptance:** Unit test truncating a multibyte string at a splitting index passes without panic; duplicate deleted.

---

## P1 — Architecture & integrity

### P1-1 · `supabase_rs` drags in OpenSSL and is nearly dead code
**Files:** `backend/Cargo.toml`, `backend/src/db/mod.rs`
**Problem (compile-verified):** `supabase_rs` enables reqwest's default `native-tls` → `openssl-sys` in the tree. The build **fails on any machine without OpenSSL headers** — audit could only compile by vendoring OpenSSL — defeating the Cargo.toml comment "rustls avoids OpenSSL toolchain pain". Meanwhile all real queries go through your own `RestClient`; `supabase_rs` survives only inside `Db` for `is_configured`/`ping`, which don't use it either (ping is raw reqwest).
**Fix:** Delete the `supabase_rs` dependency. Fold `ping()`/`is_configured()` into `RestClient` (it already holds base URL + key). Delete `Db` or reduce it to a type alias. One HTTP client, one copy of the key.
**Acceptance:** `cargo tree -i openssl-sys` returns nothing; `cargo check` passes on a clean machine without libssl-dev; `/health/ready` still works.

### P1-2 · Broken onboarding: no way to get an org, so no way to create a horse
**Files:** `backend/src/routes/mod.rs`, handlers
**Problem:** `POST /api/horses` requires `org_id`; `GET /api/horses` requires `org_id`. There is **no endpoint to create an org, join an org, or list my orgs**. There is also no `POST /api/profiles` — every new user 404s on `/api/profiles/me` forever. The API is a closed loop no new user can enter.
**Fix (order matters — do after P0-1 so the org-creation path is safe):**
1. `POST /api/orgs` (create via RPC from P0-1, creator becomes owner), `GET /api/orgs` (my memberships).
2. `POST /api/profiles` or auto-provision a person profile on first authenticated request (align with checklist §3 "every human has a person profiles row").
3. `GET /api/horses` defaults to "all orgs I'm a member of" when `org_id` omitted.
**Acceptance:** Integration test: fresh JWT → create org → create horse → list horses succeeds end-to-end.

### P1-3 · Chat has no persistence — schema's conversations/messages are dead code
**Files:** `backend/src/handlers/chat.rs`, `backend/src/models/conversation.rs` (unused), schema tables
**Problem:** Chat is stateless single-turn. No `ConversationRepository`, nothing writes `conversations`/`messages`, no history is sent to the model. Phase-2 "AI with memory" has no data path, and `token_usage`/`citations` columns are never populated. `Message`, `Conversation`, `HorseRelationship` models are dead code.
**Fix:** `ConversationRepository` (create conversation, append message, list recent N messages). `POST /api/chat` accepts optional `conversation_id`; persists user + assistant messages with `token_usage`; sends a bounded window (last N messages / M tokens) as context. Routes: `GET /api/conversations`, `GET /api/conversations/:id/messages` (paginated).
**Acceptance:** Two sequential chat calls in one conversation — second response demonstrably has first-turn context; rows exist under RLS for the right user; other users can't read them (authed-user test).

### P1-4 · Wrong HTTP status mapping for upstream LLM failures
**File:** `backend/src/services/llm.rs` — `map_ollama_status`, `backend/src/error.rs`
**Problem:** Ollama 401/403 → client sees 401/403, implying *their* JWT is bad, when it's *your* key misconfigured. Ollama 429 → client 400. LLM-unconfigured → 500. All misleading for clients and monitoring.
**Fix:** Add `AppError` variants: `BadGateway` (upstream auth/5xx → 502), `RateLimited` (→ 429, forward `Retry-After`), `ServiceUnavailable` (LLM unconfigured → 503).
**Acceptance:** Unit tests for the mapping; smoke test for unconfigured chat asserts 503 (update existing test asserting 500).

### P1-5 · Repositories violate your own database rules
**Files:** `backend/src/repositories/horse.rs`, `profile.rs`; `04-ops/database-rules.md` §3.5–3.6
**Problem:** Every query uses `select=*` (rules: "No `SELECT *` in hot-path SQL; name columns") and no query has a limit (rules: "Unbounded queries without LIMIT/keyset are banned"). At the stated 200k-user scale, `list_by_org` on a big org is an unbounded fetch.
**Fix:** Named column lists per repository; `limit`+`order`+keyset (`created_at,id` cursor) on all list endpoints; expose `limit`/`cursor` query params (cap limit at e.g. 100).
**Acceptance:** No `select=*` remains (`grep` clean); list endpoints return stable pages; over-cap limit is clamped.

### P1-6 · Migrations don't exist; schema.sql isn't even idempotent
**Files:** `backend/migrations/` (empty), `Supabase/schema.sql`
**Problem:** Rules §3.2: "Migrations are versioned, reviewed, applied via git + CI — never run-in-SQL-editor." There are zero migrations. Worse, `schema.sql` re-run fails: `create type public.profile_kind as enum (...)` has no existence guard (everything else is `if not exists`/`drop policy if exists`).
**Fix:** Adopt a migration tool (`sqlx migrate`, `dbmate`, or Supabase CLI migrations — pick one, record as ADR). Convert `schema.sql` into `0001_init.sql` + fixes from P0-1/2/3 as `0002_rls_hardening.sql`. Guard type creation (`do $$ begin create type ... exception when duplicate_object then null; end $$;`).
**Acceptance:** Fresh Postgres + `migrate up` twice in a row both succeed; `Supabase/schema.sql` marked as historical reference pointing at migrations.

### P1-7 · No CI, no branch protection, nothing pushed
**Problem:** No GitHub remote, no `.github/workflows`, 19 files uncommitted. Fail-gate "Main protected + required CI green" and rules §2.6 (authed-user isolation tests in CI) are unmet. One disk failure loses the entire implementation.
**Fix (sequence):**
1. Commit current work (small logical commits, not one blob).
2. Create GitHub repo, push, set `project.json.code_repo`, protect `main`.
3. CI: `cargo fmt --check`, `clippy -D warnings`, `cargo test`, plus migrations→ephemeral-Postgres→RLS isolation tests (P0-1/2/3 acceptance tests live here).
**Acceptance:** Green CI run visible on GitHub; checklist §2 items flipped **with the run link as evidence**.

---

## P2 — Hardening & completeness

| # | Issue | File(s) | Fix |
|---|---|---|---|
| P2-1 | Org/member management RLS missing: no update/delete on `org_members` (can't remove a member or change role), no update on `orgs` (can't rename) | schema.sql | Owner/admin-gated update+delete policies; owner-gated org update |
| P2-2 | CRUD incomplete: no `GET /api/horses/:id` (repo method exists, unrouted), no update/delete for horses or profiles, no relationships endpoints (model + table + RLS exist, zero code) | routes, handlers | Add get/update(PATCH)/delete for horses; profile update; `GET/POST /api/horses/:id/relationships` |
| P2-3 | JWT validation: `aud` off, `iss` unchecked, `role` claim unenforced; Supabase is migrating new projects to asymmetric JWKS — HS256 secret is legacy | middleware/auth.rs | Validate `aud="authenticated"` + `iss`; plan JWKS (RS256/ES256) support; note in an ADR |
| P2-4 | `/health` (public) discloses env + key-presence booleans | handlers/mod.rs | Public `/health` → `{"status":"ok"}` only; keep detail on authed `/health/ready` |
| P2-5 | Stringly-typed domain: `sex`, `visibility`, `status`, `kind`, message `role` are `String` in Rust while the DB has enums/CHECKs — invalid values 400 with raw PostgREST snippets | models/*.rs | Rust enums with serde; DB errors stop reaching clients verbatim |
| P2-6 | PostgREST/DB error snippets forwarded to clients in `BadRequest`/`NotFound` (leaks schema detail) | repositories/rest.rs `map_status` | Log full body; return generic messages + machine-readable error codes |
| P2-7 | `x-request-id` layered inside `TraceLayer` → TraceLayer's own spans lack the ID | routes/mod.rs | Move request-id layer outermost, or feed TraceLayer's `make_span_with` from the header |
| P2-8 | No inbound request timeout layer; LLM call holds 60s | routes | `tower_http::timeout::TimeoutLayer` (e.g. 30s general; chat exempt or SSE later) |
| P2-9 | Test gaps: no wiremock tests for repositories (PostgREST contract), no CORS assertion, no pagination tests | tests/ | Add `wiremock` dev-dep; cover P0-5, P1-4, P1-5 acceptance cases |
| P2-10 | No `INSTALL`/run docs for backend: `.env` creation, Supabase local setup, JWT secret retrieval | backend/README.md | Write it; `smoke: cp .env.example .env` + documented placeholders behavior (placeholder keys are silently treated as absent — surprising) |

---

## P3 — Process & truth maintenance

### P3-1 · Commit discipline
Everything in P0/P1 lands as reviewable commits referencing this PRD's item IDs (e.g. `fix(rls): P0-1 org_members bootstrap escalation`). No more 19-file uncommitted drifts.

### P3-2 · The status prompt overclaims — stop it at the source
Future status updates follow the checklist's own rule: **no claim without evidence** (commit hash, test run, CI link). "CRUD implemented" when it's list+create is how technical debt hides.

### P3-3 · MASTER-CHECKLIST.md is stale and untracked
Commit it. Then update honestly — these are now *evidenced* and can move to `[x]`/`[~]`:
- §2 "Initialize Git repo" `[x]` (8f76719) — already marked
- "Create Rust backend folder structure" `[x]` — already marked
- §1 "Core schema applied" → `[~]` only after migrations exist and are applied (P1-6), not before
- "RLS enabled on every tenant table" → `[~]` — enabled yes, but P0-1/2/3 must close before `[x]`
- §3 "Orgs + membership model live" → stays `[ ]` until P1-2
- "Add Supabase Rust client dependency" — **reverse this** after P1-1 removes `supabase_rs` (note why)

### P3-4 · Empty ceremony folders
`Supabase/RLS Policies/` is empty — either populate (post-P0 policy docs) or delete; empty structure implies coverage that doesn't exist.

---

## Execution order for Cursor

```
1. P1-7.1  Commit current work NOW (protects everything else)
2. P0-1 → P0-2 → P0-3   RLS fixes (one migration once P1-6 tooling exists; SQL first, tooling immediately after)
3. P0-5, P0-4            Rust safety + chat abuse surface (small, independent)
4. P1-6                  Migration tooling; fold P0 SQL into 0001/0002
5. P1-1                  Drop supabase_rs
6. P1-7                  GitHub + CI with RLS isolation tests
7. P1-4, P1-5            Error mapping, pagination/columns
8. P1-2                  Org/profile onboarding endpoints
9. P1-3                  Conversation persistence
10. P2 batch, then P3 checklist truth-up
```

**Definition of done for this PRD:** every P0/P1 item has a commit + test evidence linked in MASTER-CHECKLIST.md; CI green on GitHub; a fresh user can sign up → create org → add horse → chat with persistence, under RLS proven by authed-user isolation tests.
