# HorseGPT API (Rust / Axum)

Local HTTP API for HorseGPT: Supabase Auth JWT verification, PostgREST repos, and Ollama Cloud chat.

**Never commit `.env`.** Copy from `.env.example` only.

## Setup

```bash
cd backend
cp .env.example .env
# Edit .env with real values
cargo run
```

Default bind: `http://127.0.0.1:8080` (`BIND_ADDR`).

## Environment variables

| Variable | Required | Notes |
|---|---|---|
| `ENV` | no | `development` (default), `production`, or `test`. Production rejects placeholders. |
| `BIND_ADDR` | no | Default `127.0.0.1:8080`. |
| `SUPABASE_URL` | yes (prod) | Project URL. Local CLI: `http://127.0.0.1:54321`. |
| `SUPABASE_KEY` | yes (prod) | Anon or service-role (server only). |
| `SUPABASE_JWT_SECRET` | yes (prod) | HS256 secret; tokens must have `aud=authenticated`. |
| `OLLAMA_CLOUD_*` | chat | Primary key required for chat; see `.env.example`. |
| `CORS_ORIGINS` | prod yes | Comma-separated. Dev defaults to localhost if unset. |
| `RUST_LOG` | no | e.g. `horsegpt_api=debug,tower_http=info,info`. |

Placeholders in `.env.example` are treated as unset.

## Migrations

Versioned SQL under `migrations/`:

1. `001_initial.sql` — schema snapshot
2. `0002_rls_hardening.sql` — **P0-1/2/3** (create_org RPC, verified lock, profiles_public)
3. `0003_enum_idempotent.sql` — type create guards

Apply on Supabase SQL editor or your migration runner. Notes schema: `Supabase/schema.sql` (points at migrations as lock).

## Health

- `GET /health` — public liveness: `status`, `service`, `version` only (no env/key disclosure).
- `GET /health/ready` — **auth required**; includes supabase/ollama config + ping; `503` when Supabase ping fails.

## Auth surface (Bearer JWT)

- `GET/POST /api/orgs` — list memberships / `create_org` RPC (creator = owner)
- `GET /api/profiles/me`, `POST /api/profiles` — get/create person profile
- `GET/POST /api/horses` — list (all memberships if `org_id` omitted) / create (org writer only); `limit` (default 50, max 100) + `offset`
- `POST /api/chat` — body: `{ "message", "tier", "org_id", "conversation_id?" }` — **no** client `model`/`key`; 8KB message cap; rate-limited; persists conversations/messages
- `GET /api/conversations`, `GET /api/conversations/:id/messages` — paginated

### Chat error semantics

| Condition | Status |
|---|---|
| Missing/invalid JWT | 401 |
| Not org writer for `org_id` | 403 |
| Oversize message / bad body | 400 |
| Client sent `model` or `key` | 422 |
| Rate limited | 429 |
| LLM not configured | **503** |
| Upstream Ollama 401/5xx | **502** |
| Upstream Ollama 429 | **429** |

## Tests

```bash
cd backend
cargo check
cargo test
# Live RLS (P0-1) when env present:
# cargo test --test rls_isolation -- --ignored --nocapture
```

## Layout

- `src/routes/` — router (timeouts, CORS, chat rate limit)
- `src/handlers/` — thin HTTP
- `src/repositories/` — PostgREST (named `select=`, no `supabase_rs`)
- `src/services/` — LLM + membership + chat persistence
- `migrations/` — versioned SQL lock
- `tests/smoke.rs`, `tests/rls_isolation.rs`
