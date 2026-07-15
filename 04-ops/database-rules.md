# Database rules (Postgres / Supabase)

**Authority:** Book I §A6, §A10, §0.16, §0.52, Part H §3 (Data layer).  
**Schema file (v0 draft in this notes tree):** `Supabase/schema.sql`  
**Rule:** code-repo migrations are the lock once `project.json.code_repo` exists. Ad-hoc SQL in the dashboard is a SEV unless followed by a migration in the same day.

---

## 1. Tenancy

1. One Supabase product plane at launch — HorseGPT and Yalls surfaces share one Postgres (§0.52).
2. Every tenant-scoped table carries `org_id` (uuid, not null) unless an ADR documents a public/ghost exception.
3. Tenant scope is derived from the auth token / membership tables — **never** from a client-supplied header alone.
4. Cell sharding by `org_id` is the future scale path; do not invent a second tenancy key.

## 2. RLS (non-negotiable)

1. `ALTER TABLE … ENABLE ROW LEVEL SECURITY` on every table that holds user, org, or profile data.
2. No policy may be `USING (true)` / `WITH CHECK (true)` for authenticated roles on tenant data.
3. Policies must use `(select auth.uid())` **once per query**, not `auth.uid()` evaluated per row.
4. Every column used in a policy filter is indexed.
5. Service-role bypasses RLS — treat service-role like root: server-only, alarmed, never in the browser.
6. Isolation is proven by CI running **as an authenticated user**, asserting zero cross-tenant rows. Passing as service-role does not count.
7. Ghost / public reads: allow only columns and rows whose visibility is explicitly public (or licensed-source facts). Private facts must fail closed.

## 3. Schema change process

1. Expand/contract only — additive first; drop columns in a later migration after code no longer reads them.
2. Migrations are versioned, reviewed, and applied via git + CI — never “run this in SQL editor and forget.”
3. Every migration PR includes:
   - up SQL
   - RLS policies for new tables (or explicit `ENABLE` + deny-all until policies land in the same PR)
   - indexes for FK and RLS filter columns
   - a short note of which checklist items this closes
4. Destructive changes (drop table, drop column with data, rewrite PK) require an ADR appended to Book I §0 **and** a rollback/restore note in `04-ops/runbooks/`.
5. No `SELECT *` in hot-path application SQL; name columns.
6. Unbounded queries without `LIMIT` / keyset on user-facing paths are banned.

## 4. Keys, types, and integrity

1. Primary keys: `uuid` (prefer `gen_random_uuid()`).
2. Timestamps: `timestamptz`, default `now()` on create; maintain `updated_at` where mutable.
3. Foreign keys named and indexed; `ON DELETE` behavior explicit (prefer restrict for money/ledger-adjacent; cascade only where child is purely owned).
4. `NOT NULL` on scoping keys and status enums; use CHECK or Postgres enums for closed sets.
5. Soft-delete only with a documented retention/hard-delete path (GDPR delete must reach every store).

## 5. Vectors & memory

1. Vectors live in the same Postgres (pgvector + HNSW sized to memory).
2. Embedding rows stamp the **embedding model/version**.
3. Agent memory (if any) is RLS-scoped by `agent_uuid` / owning org — never global.

## 6. Roles & secrets

1. Anon / authenticated / service_role stay separated; billing keys and Stripe secrets do **not** live in this DB project’s client-exposed config.
2. Pooler: hot traffic through Supavisor transaction mode; know `max_connections` cold.
3. From v2.5: analytics/ledger firehose does not query the OLTP primary (§0.31) — do not add dashboard SQL that violates this early “just for convenience.”

## 7. Escape hatch

Any rule above may be broken **only** via an ADR in Book I §0 naming the first-principles reason, the exact rule overridden, and an expiry. An ADR not in §0 does not exist.

## 8. Enforcement checklist (paste into PRs)

- [ ] New tables have RLS on + policies in the same migration
- [ ] `(select auth.uid())` used in policies
- [ ] Policy columns indexed
- [ ] `org_id` present where tenant-scoped
- [ ] Authed-user isolation test updated or justified N/A
- [ ] No secrets in SQL or migrations
- [ ] Expand/contract safe
