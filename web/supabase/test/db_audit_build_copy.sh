#!/usr/bin/env bash
# build a fresh local copy of the HorseGPT APP schema from repo migrations
DB=${1:-audit}
dropdb -h /tmp -p 55432 -U postgres --if-exists $DB; createdb -h /tmp -p 55432 -U postgres $DB
P="psql -h /tmp -p 55432 -U postgres -d $DB -v ON_ERROR_STOP=1 -q"
$P -c "create schema extensions; create extension pgcrypto schema extensions; create extension if not exists \"uuid-ossp\" schema extensions; create extension if not exists pg_trgm schema extensions;" 2>&1 | grep -v NOTICE
$P -f /home/claude/horsegpt/web/supabase/test/auth_stub.sql
cd /home/claude/horsegpt/web/supabase/migrations
for f in *.sql; do [ -n "$SKIPFIX" ] && [[ $f == *db_audit_fixes* ]] && continue; if ! $P -f $f > /tmp/m_$f.log 2>&1; then echo "FAIL $f"; grep -m2 ERROR /tmp/m_$f.log; fi; done
$P -At -c "select table_schema,count(*) from information_schema.tables where table_schema not in ('pg_catalog','information_schema') group by 1 order by 1"
