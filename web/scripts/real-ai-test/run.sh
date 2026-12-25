#!/bin/bash
# One-off test, never merged: runs this code inside a Vercel test build with its own throwaway database and asks the
# 100 questions with the platform's real AI keys. Only the names listed below are passed on, nothing is printed from
# them, and the app here has no address or key of the live app database, Stripe, or email.
set -u; cd "$(dirname "$0")/../.."; mkdir -p real-ai-out; OUT=$PWD/real-ai-out
[ "${VERCEL_ENV:-}" = production ] && { echo "refused: not for production"; exit 1; }
node scripts/real-ai-test/who.mjs || { echo "both accounts refused"; echo refused > $OUT/index.html; exit 0; }
for d in /usr/lib/postgresql/16/bin /usr/bin; do [ -x $d/initdb ] && PG=$d && break; done
if [ -z "${PG:-}" ]; then dnf install -y -q postgresql16-server postgresql16-contrib >/tmp/dnf.log 2>&1 || { tail -5 /tmp/dnf.log; exit 1; }; PG=/usr/bin; fi
P=${TEST_PG_PORT:-55433}; D=/tmp/ratpg; mkdir -p $D && chown postgres $D
as_pg() { su postgres -s /bin/bash -c "cd /tmp; $1"; }
as_pg "$PG/initdb -D $D/data -A trust -E UTF8 --locale=C.UTF-8 >/dev/null && $PG/pg_ctl -w -D $D/data -o '-p $P -k $D -c listen_addresses=127.0.0.1' -l $D/log start >/dev/null" || { tail -5 $D/log; exit 1; }
DB=postgresql://postgres@127.0.0.1:$P/horsegpt_test
BASE=(PATH="$PATH" HOME=/tmp NEXT_TELEMETRY_DISABLED=1 LOCAL_DB_URL=$DB TEST_DATABASE_URL=$DB LOCAL_STACK_PORT=54321 LOCAL_STORAGE_DIR=/tmp/ratstor
  NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=local-anon-key SUPABASE_SECRET_KEY=local-service-key)
KEYS=(); for k in OLLAMA_API_KEY OLLAMA_API_KEY_BACKUP FALLBACK_MODEL HORSE_LOOKUP_KEY REGISTRY_SUPABASE_URL REGISTRY_PUBLISHABLE_KEY; do
  if [ -n "${!k:-}" ]; then KEYS+=("$k=${!k}"); echo "$k is set"; else echo "$k is NOT set"; fi; done
env -i "${BASE[@]}" node scripts/local-stack.mjs --reset >/tmp/stack.log 2>&1 & S=$!
for i in $(seq 90); do grep -q "API stand-in" /tmp/stack.log && break; sleep 1; done; tail -2 /tmp/stack.log
env -i "${BASE[@]}" node scripts/seed-test-member.mjs || exit 1
"$PG/psql" -q "$DB" -v ON_ERROR_STOP=1 -f scripts/real-ai-test/facts.sql || exit 1
"$PG/psql" -q "$DB" -v ON_ERROR_STOP=1 -f scripts/real-ai-test/sources.sql || exit 1
( while :; do env -i "${BASE[@]}" "${KEYS[@]}" npx next dev -p 3100; echo "app stopped ($?), starting it again"; sleep 1; done ) >/tmp/app.log 2>&1 & A=$!
env -i "${BASE[@]}" OUT=$OUT LIMIT=${LIMIT:-100} IDS=${IDS-} node scripts/real-ai-test/ask.mjs; R=$?
grep -aiE "error|fail|refus|credits|search limit" /tmp/app.log | cut -c1-220 | sort | uniq -c | sort -rn | head -40 > $OUT/app-errors.txt
grep -aE "app stopped|memory" /tmp/app.log | head -5; kill $A $S 2>/dev/null; pkill -f "next dev"; pkill -f next-server; as_pg "$PG/pg_ctl -D $D/data -m immediate stop >/dev/null"
echo "<a href=answers.json>answers</a>" > $OUT/index.html; exit $R
