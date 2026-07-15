# Migrate-up (Epic 0 / P1-6)

## Command

From `backend/`:

```bash
# Ephemeral / CI-style (stub auth schema + roles):
AUTH_STUB=1 DATABASE_URL=postgres://USER:PASS@HOST:5432/DB ./scripts/migrate-up.sh
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f ci/post_migrate_grants.sql

# Production Supabase (auth already present — do NOT set AUTH_STUB):
DATABASE_URL=postgres://... ./scripts/migrate-up.sh
```

## Numbering

Files are `NNNN_description.sql` (four digits), applied in lexical order:

1. `0001_initial.sql`
2. `0002_rls_hardening.sql` — includes FORCE RLS; drops unsafe bootstrap insert (P0-1)
3. `0003_enum_idempotent.sql`

Tracking table: `public.schema_migrations`. A second `migrate-up` is a no-op success.

## Local proof (2026-07-15)

Fresh `postgresql@16` via Homebrew (`initdb` → port 55432):

1. `AUTH_STUB=1 ./scripts/migrate-up.sh` — applied 0001/0002/0003
2. `psql … -f ci/post_migrate_grants.sql`
3. `AUTH_STUB=1 ./scripts/migrate-up.sh` — skipped all three (schema_migrations)
4. `RLS_DATABASE_URL=… cargo test --test rls_isolation` — **4/4 passed**

CI job `rls` in `.github/workflows/backend-ci.yml` repeats this on ephemeral Postgres 16.
