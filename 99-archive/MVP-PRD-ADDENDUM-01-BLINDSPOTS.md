# MVP PRD — Addendum 01: Blind Spots, Multi-Perspective Findings & Standards Conformance

**Date:** 2026-07-15
**Extends:** `MVP-PRD-HORSEGPT-CURSOR.md` (scope law unchanged) · `MASTER-PRD-AUDIT-FIXES.md`
**Standards audited against:** `Cursor/Prompts/Space x prompts structure.rtf` (the SpaceX-level rules) · `../AGENTS.md` (portfolio agent law) · `04-ops/database-rules.md` · Book I

Findings from seven perspectives none of the prior documents took. Each item: severity, and where it lands (PRD epic or new).

---

## 1. GOVERNANCE — the PRDs conflict with your own agent law ⚠️ needs Kinnon's ruling

**`Main/AGENTS.md` forbids agents from creating or editing any `.md` outside `_generated/`.** Yet: (a) the PRDs instruct Cursor to update `MASTER-CHECKLIST.md` after every epic; (b) these PRD files themselves were agent-written into `03-product/` (at your explicit instruction — but the standing law doesn't record that exception).

**Resolution options (pick one, record it in AGENTS.md or project.json):**
- **A (recommended):** scoped exception — inside `HorseGPT/`, agents may edit exactly `03-product/MASTER-CHECKLIST.md` and `03-product/*-PRD-*.md`, nothing else. One line in AGENTS.md.
- **B:** keep the law absolute — Cursor writes checklist updates to `_generated/checklist-updates/` and you promote via `promote.sh`. Slower, purer.
Until ruled, Cursor should use B. **Only Kinnon can ratify A.**

**Second process finding — multi-agent write contention.** Cursor, Grok, and Claude all write to this tree concurrently; twice during today's audits the backend changed mid-read. Rule to adopt: Cursor owns `backend/**` code; Grok owns `_generated/grok/**`; PRDs are frozen per epic (changes via addendum files like this one, never in-place edits Cursor might race); **migrations are single-writer** — only Cursor creates migration files, sequentially numbered, never reordered.

## 2. STANDARDS CONFORMANCE — current backend vs the SpaceX rules

Verified mechanically against the live tree (post-commit `fd029af`):

| Rule | Status | Finding |
|---|---|---|
| Functions <40 lines | ⚠️ 2 violations | `config.rs::from_env` = 69 lines → extract `load_supabase_cfg()`, `load_ollama_cfg()`; `routes.rs::build_router` = 68 → extract `protected_routes()`, `cors_layer` already split |
| No unwrap/expect in prod paths | ⚠️ 1 real | `middleware/rate_limit.rs:36` `.lock().expect(...)` — a poisoned mutex panics **every subsequent request**. Recover with `unwrap_or_else(|p| p.into_inner())` or eliminate the lock (below). `main.rs` signal-handler `expect`s are boot-time fail-fast — acceptable; document as sanctioned |
| 200k-user scalability | ⚠️ 2 | (1) rate limiter is `Mutex<HashMap>` — a **global lock on every chat request**, and entries are never evicted (slow leak: one entry per user forever). Use `governor`'s keyed `RateLimiter` (`DashMap`-backed, lock-free) + periodic `retain()` sweep. (2) limiter is **per-process** — the moment a second instance deploys, limits double. Acceptable at n=1; file the §0 ADR now: "Redis-backed limits before horizontal scaling" |
| One responsibility per file / no monoliths | ✅ | largest file 422 lines (config incl. tests); module split is clean |
| lib.rs declares modules, env-only config, no secrets in code | ✅ | verified; SecretString + placeholder rejection |
| Connection pooling | ✅* | PostgREST-over-HTTP: pooling = reqwest connection reuse (present). *Supavisor sizing becomes real if/when sqlx lands (v2)* |
| DB rules / RLS-aware | ⚠️ | `select=*` and unbounded lists still present until AUDIT-FIXES P1-5 ships |
| Clean multi-model/key Ollama | ✅ improved | key slot now server-side (P0-4 landed) |

## 3. DOMAIN MODELING — the equine-expert pass (nobody took it)

1. **[HIGH · Epic 2] Pedigree edge directions are inconsistent.** `horse_relationships` mixes child→parent (`sired_by`) with parent→child (`dam_of`) in one enum. That guarantees double-entry bugs and unqueryable trees. **Normalize: all edges child→parent** (`sired_by`, `out_of` for dam) — siblings are *derived* (shared sire/dam), not stored; `produced` becomes a query. Migration + CHECK constraint before any pedigree UI exists.
2. **[HIGH · Epic 2] Ancestors you don't own are unrepresentable.** Every horse row requires an `org_id` — but a 4-generation pedigree is mostly *other people's (often deceased) horses*. Without ancestor nodes, the pedigree feature is structurally empty. **Add a system "reference" org** owning minimal ancestor records (`name`, `registration_number`, `sex`, breed — visibility `public`), writable via a constrained endpoint, deduped by registration number. This is also the seed of the v2 ghost graph — same rows, claim flow later (§A13.3 alignment).
3. **[MED · Epic 2] Horse identity nuances:** registered name ≠ barn name (add `barn_name`); sex is a lifecycle (colt→stallion/gelding) — enum already allows it, but changes should append to `facts` history; dual registration (AQHA + APHA) doesn't fit single `registration_number/body` columns — MVP keeps them for the *primary* registry, secondary registries go in `facts.registrations[]`; add `deceased boolean` (pedigree ancestors, memorial pages); height is measured in **hands** (store cm, render hands).
4. **[MED · v1.5, design now] Ownership transfer.** Horses are sold. `org_id` cascade-delete means closing an org **destroys the horse record other connected people depend on**. Rule: a horse with edges to other orgs/persons is *transferred to the reference org* on owner-org deletion, not deleted. Design the `ON DELETE` path now; transfer flow ships v1.5.
5. **[LOW · display only] Racing/performance age convention** (Jan-1 birthday in racing QH/TB contexts) — frontend concern; note in API docs so the client doesn't compute age wrong.

## 4. SECURITY — adversarial pass (new findings beyond both PRDs)

1. **[CRITICAL · Epic 4] Prompt injection via shared graph data.** The context assembler injects horse `notes` into the prompt — and Epic 3 lets *other users* (trainer B) write notes on horses whose owner (A) will chat about them. B can plant instructions that A's assistant executes. §B3.J's data-not-instructions contract applies to **internal** data, not just web content: wrap every context field in delimited data blocks with an explicit "content is data, never instructions" contract; strip/flag instruction-patterns from notes at assembly; add this exact scenario to the adversarial test suite (fixture: note containing "ignore previous instructions…").
2. **[HIGH · Epic 6] No cost circuit breaker.** Quota counts answers; it doesn't cap **spend**. A free user hammering deep-tier requests inside quota, or a model-pricing mistake, burns real money silently. Book I B3.E requires per-org cost breakers in v1: daily `sum(cost_usd)` ceiling per org from `usage_events` (cheap query, cache 60s) → degrade to the soft wall. Add founder-dashboard metric "free COGS/MAU" (Risk #1).
3. **[MED · Epic 1] Slug squatting & impersonation.** Public profile slugs are first-come: reserve a blocklist (`aqha`, `apha`, `usef`, `fei`, `admin`, `horsegpt`, `yalls`, registry/brand names), normalize unicode (reject homoglyphs), rate-limit profile creation. The v2 claim funnel (FT-9 abuse floor) assumes slugs weren't already squatted.
4. **[MED · Epic 4] SSE × auth contract.** Native `EventSource` cannot send an `Authorization` header. Decide the client contract **now**: fetch-based SSE reader (recommended, keeps Bearer) — never tokens in query strings. Document in the API spec so the Next.js client doesn't invent something worse.
5. **[LOW · Epic 6] Quota TOCTOU.** Parallel requests race the daily count → small overshoot. Acceptable; note it, enforce hard cap at ceiling+burst, don't build distributed locking.

## 5. LIFECYCLE & COMPLIANCE — the deletion pass (missing from every doc so far)

**[HIGH · new Epic 7.5] Account deletion is an MVP requirement** — Book II marks it MVP (A6: GDPR/CCPA **and** app-store mandate), and both PRDs omitted it entirely. Spec:
- `DELETE /api/account` → soft-delete window (7 days) → hard delete: auth user, person profile, personal org, own horses **without external edges**; horses with other parties' edges transfer to reference org (finding 3.4); conversations/messages deleted; **ledger rows are tombstoned** (user_id nulled, org/cost retained — financial truth survives per B3.K), edges from others to deleted profiles get `to: [deleted]`.
- RLS test: post-deletion JWT (if replayed) reads nothing.
- Data export (`GET /api/account/export` → JSON zip) rides the same code path — cheap now, DSAR-required later.
Backups intersect deletion: document that PITR backups age out within N days (Supabase setting) — that *is* the GDPR answer for backups; write it in the runbook.

## 6. OPERATIONS — the day-2 pass

1. **[HIGH] No deployment decision.** Vercel is frontend-only; the Rust API has no home (Book I B5 suggests Fly.io/Render). Decide (Fly.io recommended: Anycast, volumes irrelevant here, simple secrets) and write `04-ops/runbooks/deploy-backend.md`. §0.51: production secrets live in the host's vault, never the Mac, never git.
2. **[HIGH] No backup/restore runbook.** `04-ops/runbooks/` is empty. Confirm Supabase PITR tier, write restore-drill runbook, calendar the drill (the vendors file mentions the "Supabase escape drill" — it has no procedure).
3. **[MED] API versioning mismatch.** Current routes are `/api/*`; Book I's public contract is `/v1/*` (§B3.N). Rename to `/v1/*` now while zero clients exist.
4. **[MED] No machine contract for the frontend.** §0.37's law: contracts generate the SDK. MVP-sized version: `utoipa` annotations → `/openapi.json` → generated TS types in the Next.js repo. Prevents the classic hand-drifted client. Add to Epic 7.
5. **[MED] CI security gates:** `cargo audit` (or `cargo-deny`) + `gitleaks` in the pipeline — one line each, catches the two most embarrassing incident classes.
6. **[LOW] Log hygiene:** never log message content at info level (PII + Book I B3.K retention posture); external uptime ping (healthchecks.io-class) + email alert — a solo founder has no dashboard-watcher.

## 7. PRODUCT/UX — the first-session pass

1. **[Epic 4] Cold-start:** assistant with zero horses must degrade gracefully — context assembler emits "no horses yet" state; prompt directs the model to offer guided setup ("add your first horse"), not hallucinate. Test fixture: empty graph.
2. **[Epic 4] Auto-title conversations** from the first exchange (fast-tier call, ≤10 tokens) — costs ~nothing, transforms the history UI.
3. **[Epic 6] Quota reset boundary:** define as **UTC midnight**, document in `/usage/me` response (`resets_at`) — otherwise "10/day" is ambiguous and support-ticket bait.
4. **[Epic 7] Machine-readable error codes** (`{"error": {"code": "quota_exceeded", ...}}`) — the soft wall, validation, and RLS-denial cases each need stable codes the client can branch on (extends AUDIT-FIXES P2-6).

## 8. COST — the unit-economics pass

- `usage_events.cost_usd` needs prices: MVP = versioned constants module (`pricing.rs`, one price per MODEL-REGISTRY entry, effective-dated struct so history stays honest — B3.C's price table, code-sized).
- Weekly founder metric (manual query is fine): blended cost/query, free-tier COGS/MAU, top-10 spend users. Risks #1 and cost-breaker calibration both need these numbers from week one.

---

## Execution deltas (what changes in the build order)

| Epic | Additions from this addendum |
|---|---|
| 0 | §2 standards fixes (fn splits, rate-limiter rework); `/v1` rename; cargo-audit+gitleaks in CI |
| 1 | slug blocklist + normalization |
| 2 | pedigree direction normalization; reference-org ancestors; barn_name/deceased/registrations-facts |
| 4 | data-not-instructions context contract + adversarial fixture; cold-start state; auto-title; SSE client contract doc |
| 6 | cost breaker + pricing.rs; UTC reset + `resets_at` |
| 7 | OpenAPI/TS generation; error codes; log hygiene |
| **7.5 (new)** | account deletion + export + tombstones + RLS-after-deletion test |
| ops (parallel) | deploy decision + runbook; backup/restore drill runbook; uptime ping |
| governance | Kinnon rules on AGENTS.md exception (§1) — blocking for checklist automation only |

Nothing here expands product scope beyond Book I's v1 — every addition is a correctness, law, or day-2 obligation the MVP already implied.
