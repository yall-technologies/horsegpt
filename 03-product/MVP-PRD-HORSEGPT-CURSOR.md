# HorseGPT MVP — Master PRD for Cursor (v1)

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
