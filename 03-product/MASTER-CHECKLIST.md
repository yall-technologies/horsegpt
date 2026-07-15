# HorseGPT / Yalls — Master Checklist

**Status:** living  
**SSOT:** `YALLS-HORSEGPT-COMPLETE-MASTER-SYSTEM.md` (Book I wins on conflict)  
**Rule:** checkboxes move only with evidence (PR, migration, CI log, or ADR in §0). Claims without evidence stay open.

Legend: `[ ]` open · `[~]` in progress · `[x]` done · `[S]` scheduled beyond current phase · `[G]` counsel/ADR gated

---

## Critical next (founder priority)

- [~] Set up Git repository + connect to GitHub (local git yes @ many commits; **no remote** yet — P1-7.2)
- [~] Schema + RLS: migrations `001`/`0002`/`0003` + P0-1/2/3 hardening committed; apply to live Supabase still open
- [x] Rust backend folder structure (`backend/`)

---

## 0. Day-0 floor (before product build) — Part I4 / FT-*

- [ ] FT-1 — Governance freeze + ≤20% cap claimed
- [ ] FT-2 — Ten problem interviews + ONE metrics SSOT + evidence field on feature cards
- [ ] FT-3 — Founder hardening (hardware keys, endpoint baseline, continuity packet)
- [ ] FT-4 — Per-agent credentials + default-deny egress
- [ ] FT-5 — Money floor (entity, EIN, thresholds, close-lite) **before** Stripe live key
- [ ] FT-6 — Sensitive-Path Registry + RED approval budget
- [ ] FT-10 — Waivers + calendar (W-001 / W-002 / W-003 filed)
- [ ] `project.json.code_repo` set to the real git repo URL

---

## 1. Data & tenancy foundation — §A6, §0.16, §0.52

- [ ] Connect this project to a real GitHub repository
- [ ] Review and expand `Supabase/schema.sql` with full horse fields, disciplines, roles, and multi-relationship support
- [ ] Strengthen all RLS policies for proper ownership and sharing
- [ ] Create Rust backend folder structure

- [ ] One Supabase product plane at launch (HorseGPT + Yalls surfaces share Postgres)
- [~] Core schema in `backend/migrations/001_initial.sql` (not yet proven applied to a live project)
- [x] Every tenant-scoped table carries `org_id` (or explicit public/ghost exception documented)
- [~] RLS enabled on every tenant table; P0-1/2/3 hardening in `0002_rls_hardening.sql` (live apply + authed isolation still open)
- [ ] Policies use `(select auth.uid())` once per query, not per row
- [ ] Policy-filtered columns indexed
- [ ] CI: apply migrations to ephemeral Postgres + authed-user cross-tenant isolation test
- [ ] Service-role key never in client; unexpected service-role use = SEV-1 alarm
- [ ] Database rules filed at `04-ops/database-rules.md` and followed on every schema PR

---

## 2. Git & Backend Foundation

- [x] Initialize Git repo (`git init`, `.gitignore`, first commit)
- [ ] Create GitHub repository and push this project
- [x] Create Rust backend folder structure (`backend/` or `api/`) with basic Cargo.toml and main.rs
- [x] PostgREST via in-tree `RestClient` (**removed `supabase_rs`** — P1-1; `cargo tree -i openssl-sys` empty)

---

## 3. Auth & orgs — §A13, §0.23, I3 (Supabase Auth)

- [ ] Supabase Auth is the single identity system (no Clerk dual-SSOT)
- [ ] Every human who touches the platform has a person `profiles` row
- [~] Orgs + membership: `POST/GET /api/orgs`, membership guards on horses/chat (needs live Supabase evidence)
- [ ] Deny-by-default RBAC; revocation works end-to-end

---

## 4. v1 product loop — Unified Roadmap

- [ ] Rust/Axum API edge (or ADR if temporarily otherwise — cite §0)
- [ ] Auth/orgs with RLS day one
- [ ] Model gateway boundary (LiteLLM OK by §0.12 ADR; isolation non-negotiable)
- [ ] Answer pipeline: understand → retrieve → rerank → synthesize w/ citations → SSE
- [ ] Exact-match cache
- [ ] Usage ledger + Redis quotas
- [ ] Isolated billing domain (Stripe sole money keys; Free / Pro $20 / Business $40)
- [~] Thread history: ConversationRepository + ChatService persist user/assistant (needs live two-turn evidence)
- [ ] Web client (API-only; types generated from contracts)
- [ ] HorseGPT v1: 10–20 curated sources, equine prompt, manual toggle
- [ ] FT-7/FT-8 with first AI surface: MODEL-REGISTRY, embedding version on vectors, output schemas, four-checkpoint guardrails, AI disclosure, honest not-found
- [ ] Observability (Langfuse/dashboards) + thumbs feedback
- [ ] Yalls Points earn table (no convertibility language — §0.29)
- [ ] CDP application submitted (queue while v1 ships)
- [ ] Smart-contract scope doc written (not deployed)
- [ ] Part G resource-schema generator bootstrapped (Orders, Products, Settings/General)

---

## 5. Fail-gates (self-audit) — Part H1

Trip any of these = hard FAIL until fixed or PASS-BY-ADR with expiry:

- [ ] RLS never off on tenant data
- [ ] No secret reachable from client/edge
- [ ] No Python on the sync hot path (unless ADR + expiry)
- [ ] Main protected + required CI green
- [ ] Payment keys never in the user-facing app
- [ ] Restitution never runs without §0.28 dispute-ratio ceiling
- [ ] No public points→token convertibility communication pre-T1

---

## 6. Phase gates (do not pull forward without ticket override)

| Phase | When | Gate |
|---|---|---|
| v2 | months 3–6 | Profile graph, ghosts/claim, affiliates, SEO pages — after v1 loop proven |
| v2.5 | months 6–9 | Yallsify commerce + two-plane projections before Discover |
| v3 | months 9+ | Marketplaces, auctions, social only with funded moderation |
| Counsel-gated | — | Token T1, stablecoin flows, SMS beyond bare consent |

- [S] v2 checklist opened only after v1 evidence
- [S] v2.5 commerce + projection cutover
- [S] v3 network / moderation-budgeted social
- [G] Token conversion / buyback (§0.29, §C3)

---

## 7. Audit harness — Part H

- [ ] Checklist generation wired to Book I section numbers (H3)
- [ ] First self-audit run; UNKNOWN density ≤40%
- [ ] Builder ≠ auditor on the run

---

## How to update this file

1. Evidence first (link PR / migration / CI / §0 ADR id in the line note).  
2. Never mark Done from chat memory alone.  
3. If Book I conflicts with this checklist, **Book I wins** — amend this file in the same change.
