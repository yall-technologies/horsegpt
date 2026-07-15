# HorseGPT API (Rust / Axum)

Local HTTP API for HorseGPT: Supabase Auth JWT verification, PostgREST repos, and Ollama Cloud chat.

**Never commit `.env`.** Copy from `.env.example` only. Real keys stay on your machine (and in hosting secret stores later). `.gitignore` already ignores `.env`.

## Setup

```bash
cd backend
cp .env.example .env
# Edit .env with real values (see table below)
cargo run
```

Default bind: `http://127.0.0.1:8080` (`BIND_ADDR`).

## Environment variables

| Variable | Required | Where to get it / notes |
|---|---|---|
| `ENV` | no | `development` (default) or `production`. Production rejects placeholder secrets. |
| `BIND_ADDR` | no | Default `127.0.0.1:8080`. |
| `SUPABASE_URL` | yes (prod) / recommended locally | Supabase Dashboard → **Project Settings → API → Project URL**. Local CLI default: `http://127.0.0.1:54321`. |
| `SUPABASE_KEY` | yes (prod) / recommended locally | Same page → **anon** `public` key (or service role only on the server — never in a browser). |
| `SUPABASE_JWT_SECRET` | yes (prod) / recommended locally | Dashboard → **Project Settings → API → JWT Secret**. Used to verify `Authorization: Bearer` access tokens (HS256). |
| `OLLAMA_CLOUD_BASE_URL` | no | Default `https://ollama.com/v1` (OpenAI-compatible chat completions). |
| `OLLAMA_CLOUD_API_KEY` | yes for chat | Create at [ollama.com/settings/keys](https://ollama.com/settings/keys) (sign in at ollama.com). Paste the key into `.env` — do not commit it. Docs: [Ollama authentication](https://docs.ollama.com/api/authentication). |
| `OLLAMA_CLOUD_API_KEY_2` | no | Optional second key (same settings page) for failover / alternate quota (`key: "secondary"` on chat). |
| `OLLAMA_CLOUD_MODEL_FAST` | no | Default `llama3.2`. Override with any cloud-capable model id your account can call. |
| `OLLAMA_CLOUD_MODEL_DEEP` | no | Default `qwen2.5:14b`. |
| `RUST_LOG` | no | e.g. `horsegpt_api=debug,tower_http=info,info`. |
| `CORS_ORIGINS` | no | Comma-separated origins. Defaults include localhost `3000` / `5173` / `8080`. |

Placeholders in `.env.example` (`your-anon-or-service-role-key`, `your-ollama-cloud-api-key`, etc.) are treated as unset — chat will report LLM not configured until you set a real primary Ollama key.

## Run

```bash
cd backend
cargo run
```

Health (no auth):

```bash
curl -sS http://127.0.0.1:8080/health
```

Expected JSON includes `"status":"ok"`, `"service":"horsegpt-api"`, plus `supabase_configured` / `ollama_configured` booleans (presence of non-placeholder keys — never the secrets themselves).

## `POST /api/chat`

**Auth required.** Body:

```json
{
  "message": "What are early signs of colic?",
  "model": null,
  "tier": "fast",
  "key": "primary"
}
```

| Field | Required | Notes |
|---|---|---|
| `message` | yes | Non-empty user text. |
| `model` | no | Explicit model id; otherwise `OLLAMA_CLOUD_MODEL_FAST` or `_DEEP` from `tier`. |
| `tier` | no | `"fast"` (default) or `"deep"`. |
| `key` | no | `"primary"` (default) or `"secondary"` / `"2"`. |

Response: `{ "content": "...", "model": "..." }`.

### Example curl (live Ollama)

Replace `$SUPABASE_ACCESS_TOKEN` with a real Supabase Auth access token (from your client sign-in / Dashboard Auth user session — not the JWT secret).

```bash
curl -sS http://127.0.0.1:8080/api/chat \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"message":"Say hello in one short sentence.","tier":"fast"}'
```

Without a valid Bearer token you get **401**. With a valid token but no `OLLAMA_CLOUD_API_KEY` in `.env`, you get **500** with an LLM-not-configured error (route is live; Ollama is not).

## Smoke tests (no live Ollama / no live Supabase)

Prefer these over calling Ollama with real keys during local CI:

```bash
cd backend
cargo check
cargo test
```

Covered:

- `GET /health` public OK JSON
- Protected routes (`/api/profiles/me`, `/api/horses`, `POST /api/chat`) reject missing Bearer (**401**)
- Authed `POST /api/chat` without Ollama key returns **500** LLM-not-configured (proves the real chat handler path)

## Layout

- `src/main.rs` — process entry
- `src/routes/` — Axum router
- `src/handlers/chat.rs` — `POST /api/chat`
- `src/services/llm.rs` — Ollama Cloud OpenAI-compatible client
- `src/middleware/auth.rs` — Supabase JWT verification
- `tests/smoke.rs` — HTTP smoke tests (no network LLM)
