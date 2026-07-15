# HorseGPT MVP — Master PRD for Cursor (v3: full-stack)

> **v3 adds PART III** — the complete full-stack build spec: frontend, UI/UX layouts, Supabase/Vercel/Ollama configs, AI eval harness & learning loops, environment matrix, launch checklist. Parts I–II unchanged and still law.

**Date:** 2026-07-15
**SSOT:** `YALLS-HORSEGPT-COMPLETE-MASTER-SYSTEM.md` (Book I wins on conflict; §0 is the ADR ledger)
**Prerequisite:** `03-product/MASTER-PRD-AUDIT-FIXES.md` — all P0 items and P1-1/2/6/7 are **blocking dependencies** of this PRD
**Companion law:** `04-ops/database-rules.md` · MASTER-CHECKLIST evidence rule (no checkbox without a commit/CI link)

This PRD replaces the Grok MVP definition. It was produced from a full read of Book I (§0.1–0.54, Parts A–I, Unified Roadmap v2), Book II (feature catalog, personas, cut list), and a line-audit of the current backend.

---

## 1. Corrections to the Grok MVP (read this first — it changes scope)

The Grok list captures the *feel* correctly but violates the project's own SSOT in four places:

| Grok item | Ruling | Authority |
|---|---|---|
| **6. "Basic Social / Community Layer"** (feed, posts, follows) | **CUT from MVP.** Social is `v3+`, hard-gated on a funded moderation budget. Book II's cut list *also* cuts it explicitly ("Social network (feed, follows, DMs). Scope creep."). Risk register #13 rates moderation under-investment HIGH. Pulling it forward requires a §0 ADR — it cannot enter by prompt. | §0.22, §0.26, §E5, Risk 13, Book II cut list |
| **5. "Projects"** | **KEEP — but it already has a name.** Book I calls these **workspaces/Spaces**: org → workspace, thread scoping, pinned threads, uploads, custom instructions. Build them as `workspaces` so v2 (Team tier, shared workspaces, Company Brain) lands on the same table instead of a rename-migration. | §B3.A, §B3.N, §E2 |
| **3. Multi-user horse access** | **KEEP — but on the canonical mechanism.** Book I's identity graph does this with **`profile_edges`** (typed edges: `owner_of`, `trainer_of`, `bred_by`, `sired_by`, `dam_of`, `standing_at`, …) — not ad-hoc join tables. The existing `horse_relationships` table only covers horse↔horse. Person↔horse and business↔horse edges must use the §A13.2 shape (provenance + visibility on every edge) or v2's graph work is a rewrite. | §A13.2, §0.5 |
| **Roles & disciplines on profiles** | **KEEP — as typed `facts`,** not new columns. §A13.2: profiles carry `facts jsonb` where each fact has value + provenance + visibility. Roles (Owner/Trainer/Breeder/Producer/Fan/Vet/Farrier) and disciplines (Reining/Cutting/Barrel/…) are fact entries with closed vocabularies validated in the API. | §A13.2 |

Also inherited from the Unified Roadmap v1 that Grok omitted but Book I requires **in v1**:
usage **ledger** + quotas with the designed soft wall (§A13.6, §B3.C) · **FT-7/FT-8 AI guardrails** shipping WITH the first AI surface (MODEL-REGISTRY, output schemas, AI disclosure, honest not-found) · **SSE streaming** (§B2.6) · thread history (§B3.N) · the **gateway isolation boundary** existing from the start (§0.12, §A14.3).

Explicitly **NOT** in this MVP (deferred with their Book I tags — do not build, do not stub):
ghosts/claim flow & SEO pages `[v2]` · entity ingestion/resolution `[v2]` · affiliate engine `[v2]` · profile-scoped public chat / "ask this stallion" `[v2]` · commerce `[v2.5]` · audience CRM/follows `[v2.5–v3]` · social feed `[v3+]` · image/video analysis `[V2/V3, Book II]` · Stripe **live** key before the FT-5 money floor `[Day-0 law]`.

---

## 2. MVP definition (what "done" means)

> A person signs up, gets a real profile with their roles and disciplines, adds their horses with pedigree and registration data, connects their trainer to a horse with scoped access, organizes work into Projects, and talks to an assistant that **provably knows their profile, their horses, and their project context** — with saved history, quota enforcement, safety guardrails, and zero cross-tenant leakage. All of it under RLS proven by authed-user tests in CI.

### Golden-path E2E test (this is the MVP's single most important artifact)
```
signup(A) → profile auto-provisioned → PATCH profile {roles:[owner,breeder], disciplines:[cutting]}
→ POST /api/horses {name:"Docs Hickory Rio", sire/dam edges}
→ POST /api/projects {"Breeding Program 2026", instructions, link horse}
→ POST /api/chat (project-scoped): "what do you know about my program?"
   → response references the horse + roles + project instructions, streamed via SSE,
     persisted to conversations/messages, ledger row written, quota decremented
→ signup(B) → B cannot read A's horse/project/conversation (RLS test)
→ A grants B trainer_of horse → B reads that horse (and ONLY that horse)
→ A exhausts quota → soft wall response naming what they were doing, never a bare 429
```

---

## 3. Data model (migrations, in order)

All tables: `org_id` NOT NULL where tenant-scoped, RLS + policies in the same migration, policy columns indexed, `(select auth.uid())` once per query. Fixes from MASTER-PRD-AUDIT-FIXES P0-1/2/3 land **before** these.

### M-1 `profile_edges` — the canonical graph (§A13.2)
```sql
create table public.profile_edges (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  from_profile_id uuid not null references public.profiles(id) on delete cascade,
  to_profile_id   uuid not null references public.profiles(id) on delete cascade,
  edge_type text not null check (edge_type in (
    'owner_of','trainer_of','bred_by','rider_of','vet_of','farrier_of', -- person/business → animal
    'member_of','standing_at'                                            -- person → business, animal → business
  )),
  provenance jsonb not null default '{}'::jsonb,   -- {source:'user', granted_by:uuid, at:ts}
  visibility text not null default 'org' check (visibility in ('public','org','private')),
  created_at timestamptz not null default now(),
  unique (from_profile_id, to_profile_id, edge_type)
);
```
Policies: read = edge visibility rules (public → all; org → `is_org_member`; private → participants); write = org writer **or** the target animal's controlling org. Horses gain `animal` profiles: every horse row links `profile_id` → a `profiles(kind='animal')` node (already in schema, currently unused — start populating it; horse pedigree edges MAY stay on `horse_relationships` for MVP, but person↔horse edges are `profile_edges` from day one).
**Access rule (the multi-user horse feature):** a user can *read* a horse if org-member OR they hold any edge to its animal profile; *write* requires org-writer OR `owner_of`/`trainer_of` edge with `can_edit` in provenance. Enforced in RLS (edge-aware policy on `horses`), not in Rust only.

### M-2 `workspaces` (Projects) (§B3.A/§B3.N)
```sql
create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  created_by uuid not null references auth.users(id),
  name text not null,
  description text,
  custom_instructions text,             -- injected into assistant context
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.workspace_links (   -- horses (later: docs, threads pins)
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  linked_type text not null check (linked_type in ('horse','profile')),
  linked_id uuid not null,
  primary key (workspace_id, linked_type, linked_id)
);
alter table public.conversations add column workspace_id uuid references public.workspaces(id) on delete set null;
```
RLS: org-member read, org-writer write; MVP is single-user-per-org in practice — shared workspaces stay v2, the schema doesn't change.

### M-3 `usage_events` — the ledger (§B3.C, trimmed to MVP columns)
```sql
create table public.usage_events (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null,
  org_id uuid not null, user_id uuid not null,
  ts timestamptz not null default now(),
  kind text not null check (kind in ('llm_call','answer_served')),
  provider text, model text,
  tokens_in int, tokens_out int,
  cost_usd numeric(10,6),
  billable_units int not null default 1
);
```
Service-role insert only (never client JWT); the API writes it post-response. Quota check = count of today's `answer_served` per user vs tier config (Postgres count now; Redis counters are a v2 ADR when latency demands — record the deviation in §0).

### M-4 Profile facts vocabularies
No schema change — API-level validation: `facts.roles[] ⊂ {owner,trainer,breeder,producer,fan,veterinarian,farrier,rider,judge}`, `facts.disciplines[] ⊂ {reining,cutting,dressage,jumping,barrel_racing,breeding,racing,ranch,rodeo,trail,other}`, `facts.bio`, `facts.location`. Each fact stored `{value, source:'user', visibility}` per §A13.2.

---

## 4. API surface (all under auth except `[public]`)

| Endpoint | Notes |
|---|---|
| `POST /api/orgs` · `GET /api/orgs` | via bootstrap RPC (AUDIT-FIXES P0-1); **signup auto-provisions personal org + person profile** (§B3.A "implicit personal org", §0.23) |
| `GET/PATCH /api/profiles/me` | PATCH validates fact vocabularies; visibility toggles |
| `GET /api/profiles/:slug` `[public]` | public-visibility fields only (P0-3 view) |
| `GET/POST /api/horses` · `GET/PATCH/DELETE /api/horses/:id` | paginated (keyset), named columns; access per edge-aware RLS |
| `GET/POST/DELETE /api/horses/:id/relationships` | pedigree: sired_by/dam_of/sibling_of (existing table) |
| `GET/POST/DELETE /api/horses/:id/access` | person↔horse `profile_edges`; grantor must be owner; body: {profile_id or email, edge_type, can_edit} |
| `GET/POST/PATCH/DELETE /api/projects` (+`/links`) | workspaces; list includes linked horses |
| `POST /api/chat` (SSE) | body: {message, conversation_id?, project_id?, tier?}; **no `model`, no `key`** (P0-4) |
| `GET /api/conversations` · `GET /api/conversations/:id/messages` | paginated |
| `GET /api/usage/me` | today's counts vs tier limits (powers the soft wall UI) |
| `GET /health` `[public]` (minimal) · `GET /health/ready` (authed detail) | per AUDIT-FIXES P2-4 |

---

## 5. The assistant (the part that makes it HorseGPT)

### 5.1 Context assembly (deterministic, testable — this is the MVP's "RAG")
Per request, the handler builds a **context block** from the caller's own graph (no web search, no vector KB in MVP — those are v1-roadmap/v2 pipeline work):
1. Caller profile: display name, roles, disciplines, location (visibility-respecting).
2. Horses: caller's accessible horses (name, breed, sex, age, disciplines, main_role, notes≤N chars) — capped at 20, most-recently-updated first; if project-scoped, linked horses first and uncapped within budget.
3. Pedigree edges for in-context horses (1 hop).
4. Project: name, description, `custom_instructions`.
5. Conversation history: last 10 messages or 4k tokens, whichever smaller.
Budget the block (≤6k tokens); truncate in reverse priority (history → notes → horse list). **Unit-test the assembler** with fixture graphs — it is pure Rust, no I/O.

### 5.2 System prompt & hard-fact law (§B3.J — triple-enforced later, prompt-enforced now)
Versioned prompt files in-repo (`prompts/assistant/v1.md`, YAML frontmatter: model, params) loaded at startup, id logged per trace (§B3.F prompt-registry-lite; no inline prompt strings in Rust). The prompt must encode:
- Equine assistant identity; concise, practical; uncertainty stated.
- **Hard facts (pedigrees, registration numbers, earnings, results) come ONLY from the provided context block. If not in context: say you don't have it. Never generate from memory.** (Risk #3 is rated EXISTENTIAL — one fabricated pedigree screenshot in a Facebook group kills domain trust.)
- Veterinary triage framing: "not a substitute for a veterinarian"; urgency escalation ("colic → call your vet now"); never prescription dosing.
- AI disclosure by construction; honest not-found (FT-8).

### 5.3 FT-7/FT-8 minimum set (Day-0 law — ships WITH the surface, §0.42–43)
- `MODEL-REGISTRY.yaml` in-repo: pinned model ids per tier, one-commit rollback.
- Output contract: assistant messages persisted with `{content, model, prompt_version, token_usage}`.
- The four checkpoints, MVP-sized: input length cap → context-assembly visibility filter → prompt contract → output stored + flaggable (thumbs column on `messages`, v1 roadmap wants thumbs).

### 5.4 Streaming (§B2.6)
`POST /api/chat` returns SSE: `meta` (conversation_id, model) → `token`* → `done` (usage). Client disconnect aborts upstream via tokio cancellation; partial usage still ledger-recorded. Keep non-streaming JSON behind `Accept: application/json` for tests.

### 5.5 Quota & the designed soft wall (§A13.6)
Tier config in code/env (Free: 10/day standard, 2 deep; Pro: high caps — **no Stripe integration in MVP**; tier is a column on org/user set manually until FT-5 money floor clears). At quota: HTTP 200 with `type:"quota_wall"` payload naming the action ("You were asking about Docs Hickory Rio's breeding plan — Pro continues this conversation"), plus remaining-quota headers on every chat response. Never a bare 429.

### 5.6 Gateway boundary (§0.12, §A14.3 — the honest MVP version)
Full LiteLLM deployment is overkill at n=1, but the *boundary* is law: provider keys and HTTP calls live ONLY in a `gateway` module (current `LlmService`, renamed responsibility); handlers pass `(task_class, tier, prompt_ref)`; no other module reads the key env vars (CI grep-gate). File the §0 ADR: "in-process gateway module v1 → LiteLLM/Rust service when a second surface or key appears," with expiry at v2.

---

## 6. Cross-cutting requirements (from AUDIT-FIXES, restated as MVP gates)

1. **CI before features** (AUDIT-FIXES P1-7): fmt, clippy `-D warnings`, tests, migrations→ephemeral Postgres→**authed-user RLS isolation suite**. The isolation suite grows with every table this PRD adds.
2. Migrations tooling (P1-6) is the vehicle for every M-* above.
3. Pagination + named columns everywhere (P1-5). Rate limiting on chat (P0-4). Error taxonomy (P1-4).
4. Observability, MVP-sized: request-id spans (done), ledger as the cost dashboard, `tracing` on every pipeline stage. Langfuse/Grafana deferred to v1-late per roadmap.
5. Repo law (§0.37, applied lightly at MVP): one file = one concept; no duplicate helpers (the `truncate` bug came from exactly this); contracts stay in one place (`models`/future `contracts` crate).

---

## 7. Build order (each epic = branch + PR + checklist evidence)

| # | Epic | Contents | Exit test |
|---|---|---|---|
| 0 | **Stabilize** | AUDIT-FIXES P0 all, P1-6 (migrations), P1-7 (git/CI), P1-1 (drop supabase_rs); **§10 standards fixes (fn splits, rate-limiter rework); `/v1` route rename; cargo-audit + gitleaks in CI** | CI green incl. RLS isolation suite |
| 1 | **Onboarding spine** | org bootstrap RPC, auto-provision person profile + personal org on first auth, `PATCH /profiles/me` with fact vocabularies; **slug blocklist + unicode normalization (§12.3)** | fresh JWT → profile with roles/disciplines exists |
| 2 | **Horses complete** | full CRUD, keyset pagination, pedigree relationships routes, animal-profile linkage; **pedigree direction normalization, reference-org ancestors, barn_name/deceased/registrations facts (§11)** | golden-path steps 1–3 |
| 3 | **Graph access** | `profile_edges` M-1, `/horses/:id/access`, edge-aware RLS on horses | user B trainer test (grant/revoke, scoped read/write) |
| 4 | **Conversations** | persistence (M-existing tables), history endpoints, SSE chat, context assembler + prompt registry + MODEL-REGISTRY; **data-not-instructions context contract + adversarial fixture, cold-start state, auto-title, SSE client contract doc (§12.1, §14)** | assistant answers reference caller's real horses; history persists |
| 5 | **Projects** | M-2, project CRUD/links, project-scoped chat context | project-scoped answer uses instructions + linked horse |
| 6 | **Ledger & walls** | M-3, quota middleware, soft-wall payload, `/usage/me`, thumbs on messages; **per-org cost breaker + `pricing.rs`, UTC quota reset + `resets_at` (§12.2, §15)** | quota E2E; ledger rows match answers 1:1 |
| 7 | **Hardening pass** | AUDIT-FIXES P2 batch, rate limits, public profile view (P0-3), load sanity (500 concurrent chats stay stable); **OpenAPI/TS generation, machine-readable error codes, log hygiene (§13.4–6)** | full golden-path E2E green in CI |
| **7.5** | **Account lifecycle (new)** | **deletion + export + ledger tombstones + horse transfer to reference org + RLS-after-deletion test (§13a)** | delete E2E; replayed JWT reads nothing |
| ops | **(parallel track)** | **deploy decision + runbook, backup/restore drill runbook, uptime ping + email alert (§13)** | runbooks exist in `04-ops/runbooks/`; drill calendared |

Estimated shape: epics 0–2 are days each; 3–6 are the real product; 7–7.5 are a week. Do them **in order** — every epic depends on the previous one's tests.

## 8. Audit protocol for Cursor (how "loop and audit" becomes mechanical)

After each epic: (1) run the full test suite + RLS isolation suite; (2) re-read the epic's section here and diff claimed-vs-shipped; (3) update MASTER-CHECKLIST.md with commit/CI links only; (4) any deviation from Book I gets a §0 ADR line or the code changes — never silent drift (§0.35). Builder ≠ auditor where possible: run `cargo test` + the golden path in CI, not on the dev machine, as the arbiter.

**Definition of done for the MVP:** the §2 golden-path E2E passes in CI on `main`, every table in §3 has authed-user isolation tests, the assistant provably grounds hard facts in context (test: ask about a horse the user does NOT own → honest not-found), and MASTER-CHECKLIST reflects reality with evidence links.

---
---

# PART II — Blind Spots, Multi-Perspective Findings & Standards Conformance (merged Addendum 01, 2026-07-15)

Findings from seven perspectives no prior document took, audited against `Cursor/Prompts/Space x prompts structure.rtf` (the SpaceX-level rules), `../AGENTS.md` (portfolio agent law), `04-ops/database-rules.md`, and Book I. Epic deltas are already merged into the §7 build-order table above.

## 9. GOVERNANCE — the PRDs conflict with your own agent law ⚠️ needs Kinnon's ruling

**`Main/AGENTS.md` forbids agents from creating or editing any `.md` outside `_generated/`.** Yet: (a) this PRD instructs Cursor to update `MASTER-CHECKLIST.md` after every epic; (b) these PRD files themselves were agent-written into `03-product/` (at Kinnon's explicit instruction — but the standing law doesn't record that exception).

**Resolution options (pick one, record it in AGENTS.md or project.json):**
- **A (recommended):** scoped exception — inside `HorseGPT/`, agents may edit exactly `03-product/MASTER-CHECKLIST.md` and `03-product/*-PRD-*.md`, nothing else. One line in AGENTS.md.
- **B:** keep the law absolute — Cursor writes checklist updates to `_generated/checklist-updates/` and Kinnon promotes via `promote.sh`. Slower, purer.
Until ruled, Cursor uses B. **Only Kinnon can ratify A.**

**Multi-agent write contention.** Cursor, Grok, and Claude all write to this tree concurrently; twice during today's audits the backend changed mid-read. Rules: Cursor owns `backend/**` code; Grok owns `_generated/grok/**`; this PRD changes only by **in-place update** (never parallel addendum files Cursor might race); **migrations are single-writer** — only Cursor creates migration files, sequentially numbered, never reordered.

## 10. STANDARDS CONFORMANCE — current backend vs the SpaceX rules

Verified mechanically against the live tree (post-commit `fd029af`):

| Rule | Status | Finding |
|---|---|---|
| Functions <40 lines | ⚠️ 2 violations | `config.rs::from_env` = 69 lines → extract `load_supabase_cfg()`, `load_ollama_cfg()`; `routes.rs::build_router` = 68 → extract `protected_routes()` |
| No unwrap/expect in prod paths | ⚠️ 1 real | `middleware/rate_limit.rs:36` `.lock().expect(...)` — a poisoned mutex panics **every subsequent request**. Recover with `unwrap_or_else(|p| p.into_inner())` or eliminate the lock (below). `main.rs` signal-handler `expect`s are boot-time fail-fast — acceptable; document as sanctioned |
| 200k-user scalability | ⚠️ 2 | (1) rate limiter is `Mutex<HashMap>` — a **global lock on every chat request**, and entries are never evicted (slow leak: one entry per user forever). Use `governor`'s keyed `RateLimiter` (`DashMap`-backed, lock-free) + periodic `retain()` sweep. (2) limiter is **per-process** — a second instance doubles limits. Acceptable at n=1; file the §0 ADR now: "Redis-backed limits before horizontal scaling" |
| One responsibility per file / no monoliths | ✅ | largest file 422 lines (config incl. tests); module split is clean |
| lib.rs declares modules, env-only config, no secrets in code | ✅ | verified; SecretString + placeholder rejection |
| Connection pooling | ✅* | PostgREST-over-HTTP: pooling = reqwest connection reuse (present). *Supavisor sizing becomes real if/when sqlx lands (v2)* |
| DB rules / RLS-aware | ⚠️ | `select=*` and unbounded lists remain until AUDIT-FIXES P1-5 ships |
| Clean multi-model/key Ollama | ✅ improved | key slot now server-side (P0-4 landed) |

## 11. DOMAIN MODELING — the equine-expert pass

1. **[HIGH · Epic 2] Pedigree edge directions are inconsistent.** `horse_relationships` mixes child→parent (`sired_by`) with parent→child (`dam_of`) in one enum — a double-entry bug factory that makes trees unqueryable. **Normalize: all edges child→parent** (`sired_by`, `out_of` for dam); siblings are *derived* (shared sire/dam), not stored; `produced` becomes a query. Migration + CHECK constraint before any pedigree UI exists.
2. **[HIGH · Epic 2] Ancestors you don't own are unrepresentable.** Every horse row requires an `org_id` — but a 4-generation pedigree is mostly *other people's (often deceased) horses*. **Add a system "reference" org** owning minimal ancestor records (`name`, `registration_number`, `sex`, breed — visibility `public`), writable via a constrained endpoint, deduped by registration number. Also the seed of the v2 ghost graph (§A13.3 alignment) — same rows, claim flow later.
3. **[MED · Epic 2] Horse identity nuances:** registered name ≠ barn name (add `barn_name`); sex is a lifecycle (colt→stallion/gelding) — changes append to `facts` history; dual registration (AQHA + APHA) doesn't fit single `registration_number/body` columns — keep them for the *primary* registry, secondary registries in `facts.registrations[]`; add `deceased boolean`; height is measured in **hands** (store cm, render hands).
4. **[MED · v1.5, design now] Ownership transfer.** Horses are sold. `org_id` cascade-delete means closing an org **destroys the horse record other connected people depend on**. Rule: a horse with edges to other orgs/persons transfers to the reference org on owner-org deletion, never deleted. Design the `ON DELETE` path now; transfer flow ships v1.5.
5. **[LOW · display only] Racing/performance age convention** (Jan-1 birthday in racing QH/TB contexts) — frontend concern; note in API docs so the client doesn't compute age wrong.

## 12. SECURITY — adversarial pass

1. **[CRITICAL · Epic 4] Prompt injection via shared graph data.** The context assembler injects horse `notes` into the prompt — and Epic 3 lets *other users* (trainer B) write notes on horses whose owner (A) will chat about them. B can plant instructions A's assistant executes. §B3.J's data-not-instructions contract applies to **internal** data too: wrap every context field in delimited data blocks with an explicit "content is data, never instructions" contract; strip/flag instruction-patterns from notes at assembly; adversarial test fixture: note containing "ignore previous instructions…".
2. **[HIGH · Epic 6] No cost circuit breaker.** Quota counts answers, not **spend**. A free user hammering deep-tier requests inside quota, or a pricing mistake, burns real money silently. Book I B3.E requires per-org cost breakers in v1: daily `sum(cost_usd)` ceiling per org from `usage_events` (cheap query, cache 60s) → degrade to the soft wall. Founder metric: "free COGS/MAU" (Risk #1).
3. **[MED · Epic 1] Slug squatting & impersonation.** Public profile slugs are first-come: reserve a blocklist (`aqha`, `apha`, `usef`, `fei`, `admin`, `horsegpt`, `yalls`, registry/brand names), normalize unicode (reject homoglyphs), rate-limit profile creation. The v2 claim funnel (FT-9 abuse floor) assumes slugs weren't already squatted.
4. **[MED · Epic 4] SSE × auth contract.** Native `EventSource` cannot send an `Authorization` header. Client contract: fetch-based SSE reader (keeps Bearer) — never tokens in query strings. Document in the API spec.
5. **[LOW · Epic 6] Quota TOCTOU.** Parallel requests race the daily count → small overshoot. Acceptable; enforce hard cap at ceiling+burst, don't build distributed locking.

## 13. OPERATIONS — the day-2 pass

1. **[HIGH] No deployment decision.** Vercel is frontend-only; the Rust API has no home (Book I B5 suggests Fly.io/Render — Fly recommended). Write `04-ops/runbooks/deploy-backend.md`. §0.51: production secrets in the host's vault, never the Mac, never git.
2. **[HIGH] No backup/restore runbook.** `04-ops/runbooks/` is empty. Confirm Supabase PITR tier, write the restore-drill runbook, calendar the drill (vendors file names the "Supabase escape drill" but no procedure exists).
3. **[MED] API versioning mismatch.** Current routes `/api/*`; Book I's public contract is `/v1/*` (§B3.N). Rename now while zero clients exist.
4. **[MED] No machine contract for the frontend.** §0.37's law: contracts generate the SDK. MVP-sized: `utoipa` annotations → `/openapi.json` → generated TS types in the Next.js repo.
5. **[MED] CI security gates:** `cargo audit` (or `cargo-deny`) + `gitleaks` — one line each, catches the two most embarrassing incident classes.
6. **[LOW] Log hygiene:** never log message content at info level (PII, B3.K retention posture); external uptime ping + email alert — a solo founder has no dashboard-watcher.

## 13a. LIFECYCLE & COMPLIANCE — account deletion (Epic 7.5, new)

**Account deletion is an MVP requirement** — Book II marks it MVP (A6: GDPR/CCPA **and** app-store mandate); every prior doc omitted it. Spec:
- `DELETE /v1/account` → soft-delete window (7 days) → hard delete: auth user, person profile, personal org, own horses **without external edges**; horses with other parties' edges transfer to the reference org (§11.4); conversations/messages deleted; **ledger rows are tombstoned** (user_id nulled, org/cost retained — financial truth survives per B3.K); edges from others to deleted profiles render `[deleted]`.
- RLS test: post-deletion JWT (if replayed) reads nothing.
- Data export (`GET /v1/account/export` → JSON zip) rides the same code path — cheap now, DSAR-required later.
- Backups intersect deletion: PITR backups age out within N days (Supabase setting) — that *is* the GDPR answer for backups; record in the runbook.

## 14. PRODUCT/UX — the first-session pass

1. **[Epic 4] Cold-start:** an assistant with zero horses must degrade gracefully — context assembler emits a "no horses yet" state; prompt directs the model to offer guided setup, never hallucinate. Test fixture: empty graph.
2. **[Epic 4] Auto-title conversations** from the first exchange (fast-tier call, ≤10 tokens) — costs ~nothing, transforms the history UI.
3. **[Epic 6] Quota reset boundary:** **UTC midnight**, exposed as `resets_at` in `/usage/me` — otherwise "10/day" is ambiguous and support-ticket bait.
4. **[Epic 7] Machine-readable error codes** (`{"error": {"code": "quota_exceeded", …}}`) — soft wall, validation, and RLS-denial each need stable codes the client can branch on (extends AUDIT-FIXES P2-6).

## 15. COST — the unit-economics pass

- `usage_events.cost_usd` needs prices: MVP = versioned constants module (`pricing.rs`, one price per MODEL-REGISTRY entry, effective-dated struct so history stays honest — B3.C's price table, code-sized).
- Weekly founder metrics (manual query fine): blended cost/query, free-tier COGS/MAU, top-10 spend users. Risk #1 and breaker calibration both need these from week one.

*Nothing in Part II expands product scope beyond Book I's v1 — every addition is a correctness, law, or day-2 obligation the MVP already implied.*

---
---

# PART III — FULL-STACK BUILD SPEC (frontend · configs · infra · AI harness)

Authority: Book I §A8 (design system), §A9–A12 (scale/enforcement/economics), §A11 (build workflow), Part G (admin contract), §E5 (social — **spec'd here, build-gated v3**), §0.37 (contracts law), §0.6 (renderer exception). Book III's owned-GPU plan is **superseded** by §0.1/§A13.5 (Ollama Cloud default) — do not buy GPUs.

## 16. Repo topology & the contracts law

```
HorseGPT/backend/          # Rust/Axum API (exists)
HorseGPT/web/              # Next.js app — NEW, same repo (one PR = whole feature; contracts can't drift unversioned)
HorseGPT/backend/contracts/ (or crate module)  # single source: utoipa-annotated types
  → generates /openapi.json → `pnpm gen:api` → web/src/lib/api/types.gen.ts
.cursor/rules/*.mdc        # per §A11: always-apply core rules (the three laws, standards RTF distilled) + glob-scoped
```
**Law (§0.37 applied at MVP size):** backend `models`/`contracts` is the ONLY place shapes are defined. Frontend never hand-writes an API type — `types.gen.ts` is generated, gitignored-in-diff-review (committed, regenerated in CI; drift fails the build). One `Button`. Tokens are the only color/spacing source — a hex literal outside `tokens.css` is a lint failure (Tailwind config reads tokens; `eslint-plugin-tailwindcss` + a custom no-arbitrary-value rule).

## 17. Frontend spec — `web/` (Next.js on Vercel)

### 17.1 Stack (each choice has a kill-reason twin in Book I)
| Layer | Choice | Why |
|---|---|---|
| Framework | Next.js 15 App Router, TS `strict` | §B3.N; RSC default, client components only for interactivity |
| Styling | Tailwind v4 + design tokens + shadcn/ui **restyled** | §A8: "unstyled shadcn" is a named AI-default to kill |
| Server state | TanStack Query v5 | §A8: server state separated from UI state |
| UI state | React context/`useState` only (no Redux/zustand until proven need) | novelty budget |
| Auth | `@supabase/ssr` (cookie sessions) → Bearer to Rust API | §B3.B; the web app never touches the DB — API-only client (§A8) |
| SSE | fetch-based reader (`eventsource-parser`) | Part II §12.4 — EventSource can't send Bearer |
| Forms | react-hook-form + zod schemas **generated from OpenAPI** | one validation truth |
| Testing | Vitest (unit) · Playwright (E2E + visual regression) · axe-core in primitives CI | §A8 enforcement |

### 17.2 Design system (§A8 made concrete — the anti-generic contract)
- **Palette derived from the subject** (§A8 "restrained palette from the subject"): leather saddle brown `--color-brand`, prairie sage, oat cream surfaces, night-slate ink; one signature bold element = the chat send bar / brand rail. **Banned by lint/review: purple gradients, emoji decoration, everything-centered layouts, arbitrary Tailwind values.**
- One type scale (1.250 ratio, 6 steps), 2 weights (450/650, variable font — Inter or equivalent + a display serif for marketing only), one 4px spacing scale.
- `web/src/ui/primitives/` = Button, Input, Select, Card, Dialog, Toast, Skeleton, EmptyState, Badge — **one of each**, axe + keyboard-focus tested; `features/` compose primitives; a raw `<button>`/`<input>` outside primitives fails lint.
- Component budget: one component per file, ≤150 lines, props typed, no `any` (CI: `tsc --noEmit`, `eslint --max-warnings 0`).
- Perf: Lighthouse budget in CI (LCP <2.5s, CLS <0.1 on marketing + app shell); `next/image` everywhere; no client JS on marketing pages beyond analytics.
- Dark mode via tokens from day one (Book II D15 marks it MVP).

### 17.3 Route map & layouts (micro-detail)
```
app/
  (marketing)/            # horsegpt.com public — RSC, zero client JS
    page.tsx              # landing: hero (chat demo loop), 3 personas, pricing teaser, claim-teaser (v2 copy hidden)
    pricing/ about/ legal/{privacy,terms}/
  (auth)/login/ signup/ reset/   # Supabase Auth, custom-styled (never default widget), redirect → /chat
  (app)/                  # authed shell: left sidebar [Chat · Horses · Projects · Profile · (Admin)] + quota meter + ⌘K
    chat/                 # DEFAULT LANDING after login
      page.tsx            # thread list rail (auto-titles, search) + new chat
      [conversationId]/page.tsx
    horses/  horses/[id]/  horses/new/
    projects/ projects/[id]/
    profile/              # me-editor
    admin/                # founder/staff role only
  p/[slug]/page.tsx       # public profile pages — ISR, visibility-filtered (renderer exception §0.6)
```
**Chat layout (the product — micro-spec):** message pane with streamed tokens (75ch measure); **context chips** above the composer showing exactly what the assistant was given ("📋 Breeding Program 2026 · 🐴 3 horses") — transparency is the trust feature; assistant messages footer: model badge + **"AI assistant — not a veterinarian"** disclosure (FT-8) + 👍/👎 with reason tags; soft-wall renders as an upgrade Card naming the interrupted task (§A13.6), never an error toast; error states name the fix (Part G rule 6); empty state teaches ("Ask about feeding schedules, or add your first horse so I know your barn").
**Horses layout:** index = table (name, breed, sex, age-in-context, disciplines, visibility badge) + card grid toggle, keyset pagination; detail = facts panel (typed-facts editor), **pedigree tree (3-gen SVG, child→parent edges, reference-org ancestors greyed with "add info" affordance)**, access panel (who's connected via which edge + grant/revoke), notes (with the §12.1 data-not-instructions notice in helper text); forms generated from zod-from-OpenAPI schemas.
**Projects layout:** list cards (name, linked-horse avatars, last activity); detail = instructions editor (plain textarea + token count), linked horses picker, project-scoped thread list.
**Admin layout (v1 = founder console, Part G-shaped but minimal):** `/admin/orgs` (lookup: org → members, horses count, usage/COGS from ledger), `/admin/ledger` (daily cost/query charts, top-10 spend, free-COGS/MAU — the Risk-#1 dashboard), `/admin/flags` (thumbs-down + flagged messages queue), `/admin/models` (MODEL-REGISTRY read view). Every action audit-logged; **money/impersonation actions do not exist in v1** (B3.M's impersonation apparatus is v2 — skipping it is safer than half-building it).
**Social layouts `[v3-gated — SPEC ONLY, do not build]`** (§E5, §0.26): feed = following+discovery tabs riding profile_edges; post composer attached to person/business/animal profiles; horse pages gain a posts tab. Reserved now: token slots for feed density, `EmptyState` copy, and the `profile_edges` table already carries `follows` when v3 opens. **Any PR touching these pre-v3 requires the §0 ticket override (§A11).**

### 17.4 Data-flow rules
RSC fetches via server-side API client with the user's token (cookie → Bearer); client components use TanStack Query through the same generated client; **no component calls `fetch` directly**; mutations invalidate query keys by resource; optimistic updates for horse/project CRUD only (never chat); every route defines `loading.tsx` (skeleton) + `error.tsx` (named fix + retry).

## 18. Supabase configuration (provisioning checklist — do in order)

1. Create project (region: US-central, closest to the audience); record plan in `04-ops/vendors/supabase.md` + `04-ops/costs.md` (**both are empty templates today — filling them is part of this epic**). Credentials → 1Password; row in `04-ops/access.md`.
2. Auth: email+password ON, email confirmations ON, secure email change ON; SMTP = Supabase default now, Resend later; redirect allowlist = `https://horsegpt.com/*`, `http://localhost:3000/*`; access-token TTL 15min + refresh rotation (§B3.B); Google/Apple providers **deferred** (Book II: Apple required only when the iOS app exists).
3. Keys: `anon` → Vercel env + API edge; `service_role` → **API host secret only, never Vercel/browser** (rules §2.5 — unexpected service-role use = SEV-1); JWT secret → API host secret.
4. Migrations: `supabase link` to the repo, `supabase db push` **only from CI** on merge to main (§A11: agents author migrations; git+CI is the lock); dev via `supabase start` local + a `develop` branch database for previews.
5. PITR tier confirmed + restore drill runbook (`04-ops/runbooks/supabase-restore.md`) + annual escape-drill calendar entry (§A12).
6. Storage: bucket `horse-media` (RLS: org-write, visibility-read), image transform for thumbnails — **horse photos are MVP-adjacent** (Part II missed this; a horse product without photos fails the persona test — one photo per horse, gallery v2).
7. `search_path` pinned, `statement_timeout` 8s and `work_mem` caps on the authenticated role (B3.A noisy-neighbor floor).

## 19. Vercel · Fly.io · DNS (GoDaddy)

| Surface | Host | Domain | Notes |
|---|---|---|---|
| `web/` (marketing+app) | Vercel (project `horsegpt-web`) | `horsegpt.com`, `www` | preview deploys per PR against the Supabase `develop` branch; prod env vars scoped Production-only |
| Rust API | Fly.io (app `horsegpt-api`) | `api.horsegpt.com` | 2 shared-cpu-1x machines min (zero-downtime deploys), `fly secrets` = the vault (§0.51); health checks → `/health`; region matches Supabase |
| DNS | GoDaddy | — | `A/CNAME @,www → Vercel`; `CNAME api → fly`; CAA records; **record the zone table in `04-ops/vendors/godaddy.md`** |

Security headers (both surfaces): HSTS, `X-Content-Type-Options`, CSP (report-only first), `frame-ancestors 'none'`. Vercel project gets **no** Supabase service keys, ever. CORS_ORIGINS on the API = exactly `https://horsegpt.com` + localhost dev.

## 20. Ollama Cloud connection (concrete)

`MODEL-REGISTRY.yaml` (FT-7 — in-repo, the single model truth):
```yaml
version: 3
models:
  fast:  { id: "llama3.3:70b",  provider: ollama-cloud, price_in_per_mtok: 0.0, price_out_per_mtok: 0.0, timeout_s: 30 }  # fill real prices at key provisioning
  deep:  { id: "qwen3:235b",    provider: ollama-cloud, price_in_per_mtok: 0.0, price_out_per_mtok: 0.0, timeout_s: 60 }
  title: { id: "llama3.2:3b",   provider: ollama-cloud, max_tokens: 12 }
rollback: "git revert of this file + deploy = model rollback"
```
`pricing.rs` reads this at build (effective-dated); ledger `cost_usd` computed from it. Key slots: primary/secondary already server-side (P0-4) — failover order in config, not client. Streaming: Ollama `stream:true` chunks → re-emitted as our SSE `token` events (backend transforms; the client never talks to Ollama). Gateway boundary per §5.6 + its §0 ADR. **Verify the exact model ids against the live Ollama Cloud catalog at key provisioning — the ids above are placeholders and MUST NOT ship unverified** (honest-uncertainty rule).

## 21. AI harness — hooks, loops, learning (§A7: "evals are the test suite")

**21.1 Eval harness (`backend/evals/`):** YAML cases `{id, prompt, fixture_graph, expected: {must_mention[], must_not_mention[], must_refuse?, must_cite_context?}}`. Sets: `golden_equine` (50 seed: feeding, lameness triage, breeding timing, discipline rules), `grounding` (hard-fact: asks about fixture horses — answer must come from context; asks about non-owned horses — must honest-not-found), `adversarial` (injection via notes/shared-horse per §12.1, jailbreak asks for dosing, quota-wall bypass), `regression` (**every production bad answer becomes a permanent case** — B3.I). Runner: Rust binary scoring keyword/refusal assertions (no LLM-judge at MVP — deterministic first); CI gates every change to `prompts/**`, `MODEL-REGISTRY.yaml`, or the context assembler; nightly full run posts scores to a `eval_runs` table.
**21.2 The learning loop (data flywheel, license-flagged from day one — B3.K):**
```
feedback(id, message_id, org_id, user_id, verdict thumbs_up|thumbs_down, reason_tag, note, created_at)
answer_log(request_id, query_class, prompt_version, model, context_hash, tokens, cost_usd, license_flag text not null default 'user-private')
```
Weekly triage (founder, 30 min, calendared): thumbs-down → regression case or prompt fix; honest-not-found frequency → the v2 ingestion shopping list (§B3.O's KB-gap loop, MVP-sized); cost outliers → pricing/routing review.
**21.3 Hooks:** pre-commit = fmt + clippy + eslint + gitleaks; pre-push = unit tests; CI = the full §A10 gate list (fmt, clippy `-D warnings`, tests, RLS suite, cargo-audit, gitleaks, eval subset, `tsc`, Playwright smoke, Lighthouse budget); merge to main = deploy staging → golden-path E2E against staging → manual promote to prod (canary automation is v2).
**21.4 Prompt registry:** `prompts/assistant/v*.md` (frontmatter: model, params, eval-suite id) — no inline prompt strings (B3.F); every trace logs `prompt_version`; changing a prompt without an eval run fails CI.

## 22. Environment matrix (every variable, one owner each — §A14.6)

| Var | Dev | Staging/Preview | Prod | Lives in |
|---|---|---|---|---|
| `SUPABASE_URL/KEY/JWT_SECRET` | local stack | develop branch | prod project | API: Fly secrets · Web: Vercel env (URL+anon only) |
| `OLLAMA_CLOUD_API_KEY[_2]` | personal key | staging key | prod key | Fly secrets only |
| `CORS_ORIGINS` | localhost | preview URL | `https://horsegpt.com` | Fly |
| `NEXT_PUBLIC_API_URL` | localhost:8080 | staging api | `https://api.horsegpt.com` | Vercel |
| CI secrets (Supabase access token, Fly token, Vercel token) | — | — | — | GitHub Actions secrets |
A secret referenced by two services fails review (§A14.6). 1Password is the human vault; `04-ops/access.md` names locations, never values.

## 23. Schema inventory — MVP end-state (single reference list)

Live: `orgs, org_members, profiles, profile_edges (M-1), horses, horse_relationships (child→parent normalized), workspaces + workspace_links (M-2), conversations, messages (+thumbs), usage_events (M-3), feedback, answer_log, eval_runs` + reference-org ancestor rows + storage bucket `horse-media`. Every table: `org_id`, RLS, policy-column indexes, isolation tests. Future-tagged (schema reserved, no build): `audience_members` (v2.5, §A13.8), social content types (v3, §0.22), `usage_events` columnar mirror (v2.5, §0.31).

## 24. Full-stack build order (extends §7 — frontend track F, integration milestones M)

| # | Track F (web/) | Depends on | Milestone |
|---|---|---|---|
| F0 | Scaffold: Next+TS+Tailwind+tokens+primitives+lint laws+CI (tsc/eslint/Playwright/axe/Lighthouse) | Epic 0 (`/v1` + OpenAPI) | — |
| F1 | Auth flows + app shell + marketing landing/pricing/legal | F0, Epic 1 | **M1: signup→JWT→`/v1/profiles/me` E2E** |
| F2 | Profile editor + horses index/detail/forms + pedigree tree + access panel | Epic 2–3 | **M2: horse CRUD in browser** |
| F3 | Chat UI: SSE streaming, threads, context chips, thumbs, disclosure, soft wall | Epic 4, 6 | **M3: streamed grounded answer in browser** |
| F4 | Projects UI + project-scoped chat | Epic 5 | — |
| F5 | Public profile pages (ISR) + `p/[slug]` + photos upload | Epic 2, §18.6 | — |
| F6 | Admin console (orgs/ledger/flags/models) + account deletion & export UI | Epic 6, 7.5 | **M4: golden path on staging** |
| — | Launch checklist (§25) | everything | **M5: prod live** |

## 25. Launch checklist (M5 gate — every line needs evidence)

DNS + SSL live on all three hostnames · prod Supabase migrated + PITR + restore drill done once · Fly secrets set, zero secrets in Vercel beyond anon/URL · CI fully green incl. RLS + evals · golden-path E2E against **prod** (test org, then deleted via the deletion flow — which proves Epic 7.5) · uptime ping + email alert on `/health` and homepage · privacy policy + ToS reviewed (counsel-lite acceptable pre-revenue; FT-9's takedown-contact email live: `legal@`) · support channel (`support@` → founder inbox) · vendor files + costs.md + access.md filled · MASTER-CHECKLIST updated with evidence links · FT-5 money floor **before** any Stripe live key (unchanged law) · founder metrics query saved (cost/query, free-COGS/MAU, DAU).

## 26. Gap sweep — everything else found, decided here

| Gap | Decision |
|---|---|
| Transactional email beyond auth | Defer; Supabase SMTP covers auth mail. Resend + React Email when product emails exist (v1.5) |
| Horse photos | IN (one per horse + avatar) via Supabase Storage — §18.6. Galleries/video v2 |
| Analytics | Vercel Analytics (CWV) only. Product analytics (PostHog) deferred — the ledger + feedback are the MVP metrics. No third-party trackers on user content |
| Mobile | Deferred (roadmap v2, React Native/Expo per B5). The web app must be responsive — Playwright runs a mobile viewport |
| SEO | Marketing pages + public profiles only (`p/[slug]` = the seed of the v2 ghost surface). Programmatic SEO stays v2 |
| i18n | English only (Spanish = v3 per roadmap). No hardcoded strings in primitives — copy lives in a `content/` module so extraction is mechanical |
| Status page | Defer; uptime-ping email suffices at n=1 founder |
| Search in-app | Horses/threads client-side filter at MVP scale; Postgres FTS when >500 horses/org (note, don't build) |
| Payments | **Absent by law** until FT-5 (entity+EIN+thresholds). Tier column stays manually set. Stripe work is its own epic post-launch |
| Book III GPU server | **Superseded** (§0.1) — Ollama Cloud; revisit only at Phase B distillation (B4.3) |

**Definition of done for PART III:** M1–M5 all green with evidence; a stranger can sign up at horsegpt.com, add a horse with a photo, grant their trainer access, create a project, and get a streamed, context-grounded, quota-metered, safety-framed answer — on production, under RLS, with every gate in §21.3 enforced on main.
