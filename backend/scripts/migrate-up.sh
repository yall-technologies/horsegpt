#!/usr/bin/env bash
# Apply versioned SQL in backend/migrations/ in lexical order.
# Tracks applied files in public.schema_migrations so a second run is a no-op.
#
# Usage:
#   DATABASE_URL=postgres://user:pass@localhost:5432/db ./scripts/migrate-up.sh
#   # or: PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE
#
# Optional: AUTH_STUB=1 applies ci/auth_schema_stub.sql first (ephemeral CI / local).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
MIGRATIONS_DIR="${ROOT}/migrations"
AUTH_STUB_SQL="${ROOT}/ci/auth_schema_stub.sql"

psql_cmd() {
  if [[ -n "${DATABASE_URL:-}" ]]; then
    psql "$DATABASE_URL" -v ON_ERROR_STOP=1 "$@"
  else
    psql -v ON_ERROR_STOP=1 "$@"
  fi
}

ensure_tracking() {
  psql_cmd -c "
    create table if not exists public.schema_migrations (
      version text primary key,
      applied_at timestamptz not null default now()
    );
  "
}

applied() {
  local version="$1"
  psql_cmd -tAc "select 1 from public.schema_migrations where version = '${version}'" | grep -q 1
}

apply_file() {
  local path="$1"
  local version
  version="$(basename "$path")"
  if applied "$version"; then
    echo "skip  ${version}"
    return 0
  fi
  echo "apply ${version}"
  psql_cmd -f "$path"
  psql_cmd -c "insert into public.schema_migrations (version) values ('${version}');"
}

if [[ "${AUTH_STUB:-0}" == "1" ]]; then
  echo "apply auth schema stub (AUTH_STUB=1)"
  psql_cmd -f "$AUTH_STUB_SQL"
fi

ensure_tracking

shopt -s nullglob
files=("${MIGRATIONS_DIR}"/[0-9][0-9][0-9][0-9]_*.sql)
if ((${#files[@]} == 0)); then
  echo "no migrations matching NNNN_*.sql in ${MIGRATIONS_DIR}" >&2
  exit 1
fi

for f in "${files[@]}"; do
  apply_file "$f"
done

echo "migrate-up complete"
