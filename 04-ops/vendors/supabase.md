# Supabase

**What it's for:** Primary Postgres + Auth + RLS for the HorseGPT / Yalls product plane (§0.52 — one project at launch).

**Plan / cost:** TBD — fill after project provisioning (never put keys here).

**Account:** Credential in 1Password — never here.

**What breaks if it goes down:** Auth, all tenant data, vectors, chat history, profile/horse reads. Product is hard-down without a rehearsed escape drill (§A12).

**Replacement if we had to move:** Self-hosted Postgres + GoTrue-compatible auth (or equivalent) behind the same contracts; escape drill rehearsed annually.

## Notes

- **Schema draft (notes tree):** `Supabase/schema.sql` — core tables + RLS. Promote to versioned migrations in `code_repo` when that URL is set in `project.json`.
- **Rules:** `04-ops/database-rules.md` — follow on every schema change.
- **Auth decision:** Supabase Auth over Clerk (Book I §I3) — one identity SSOT; native RLS.
- **RLS proof:** CI must test as an authenticated user (service-role bypass does not count) — §A6.
- **Pooler:** hot path through Supavisor transaction mode; know `max_connections` cold.
- **Empty folder note:** `Supabase/RLS Policies/` is legacy/empty; policies live in `schema.sql` (and later migrations), not as loose files.
- **Do not** store service-role keys, DB passwords, or JWTs in this tree.
