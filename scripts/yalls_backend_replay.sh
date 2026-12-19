#!/bin/sh
# Replays the Dec 19 yalls-backend change files on an EMPTY scratch database, in the order of
# web/supabase/yalls-backend/apply_order_20261219.yaml: apply all, undo all in reverse, apply all again.
# Prints FAIL lines for any file that errors. Never point it at live.
# Usage: scripts/yalls_backend_replay.sh postgresql://postgres@localhost:5432/replay_scratch
set -u
U="$1"
cd "$(dirname "$0")/../web/supabase/yalls-backend" || exit 2
for r in anon authenticated service_role supabase_admin; do
  psql "$U" -qc "do \$\$begin if not exists (select 1 from pg_roles where rolname = '$r') then create role $r; end if; end\$\$"
done
psql "$U" -q -f 20261216_schema_snapshot_horsegpt_data.sql >/dev/null 2>&1  # a pg_dump record; pg17-only lines may warn
psql "$U" -qc "create extension if not exists pgcrypto; create schema if not exists supabase_migrations;
  create table if not exists supabase_migrations.schema_migrations (version text primary key, name text,
  statements text[], created_by text)" >/dev/null
ORDER=$(python3 -c "import yaml; print(' '.join(yaml.safe_load(open('apply_order_20261219.yaml'))['order']))")
REVERSE=$(echo "$ORDER" | tr ' ' '\n' | tac | tr '\n' ' ')
fails=0
step() {
  for n in $2; do
    out=$(psql "$U" -X -q -v ON_ERROR_STOP=1 -1 -f "$1$n.sql" 2>&1 | grep ERROR | head -1)
    if [ -n "$out" ]; then echo "FAIL $1$n: $out"; fails=$((fails + 1)); fi
  done
  echo "$3: done"
}
psql "$U" -X -q -v ON_ERROR_STOP=1 -1 -f 20261218_schema_snapshot_raw_saddlebook.sql || exit 1
step "" "$ORDER" apply
step UNDO_ "$REVERSE" undo
step "" "$ORDER" reapply
echo "failures: $fails"
[ "$fails" -eq 0 ]
