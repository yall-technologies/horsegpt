#!/bin/bash
# One-off test, never merged: asks the questions with a model served on this computer, against a throwaway database.
# Nothing here has an address or key of the live app. Web search works only if AI_URL's server also offers /api/web_search.
# Usage: AI_MODEL=<name> [AI_URL=http://127.0.0.1:11434/v1] [AI_KEY_FILE=<file>] [AT_ONCE=1] [IDS=1,2,3] [LIMIT=100] \
#        [TEST_PG=postgresql://...] bash scripts/real-ai-test/mac.sh <folder for the answers>
# TEST_PG: a Postgres on this computer to use instead of Docker. The database in it named horsegpt_test is wiped.
set -u; cd "$(dirname "$0")/../.."; OUT=${1:?folder for the answers}; mkdir -p "$OUT"
P=${TEST_PG_PORT:-55434}; BOX=horsegpt-ai-test-pg; DB=${TEST_PG:-postgresql://postgres@127.0.0.1:$P}/horsegpt_test; DOOR=${AI_URL:-http://127.0.0.1:11434/v1}; M=${AI_MODEL:?name of the model}
case "$DOOR" in http://127.0.0.1:*|http://localhost:*) ;; *) echo "AI_URL must be on this computer"; exit 1;; esac
case "$DB" in *@127.0.0.1:*|*@localhost:*) ;; *) echo "TEST_PG must be on this computer"; exit 1;; esac
export NEXT_TELEMETRY_DISABLED=1 LOCAL_DB_URL=$DB TEST_DATABASE_URL=$DB LOCAL_STACK_PORT=54391 LOCAL_STORAGE_DIR=$OUT/storage \
  NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54391 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=local-anon-key SUPABASE_SECRET_KEY=local-service-key
S=; A=; R=
finish() { [ -n "$A" ] && pkill -P "$A" 2>/dev/null; kill $A $S $R 2>/dev/null; [ -n "${TEST_PG-}" ] || docker rm -f $BOX >/dev/null 2>&1; }
trap finish EXIT
sql() { if [ -n "${TEST_PG-}" ]; then psql -q "$DB" "$@"; else docker exec -i $BOX psql -q -U postgres -d horsegpt_test "$@"; fi; }
if [ -z "${TEST_PG-}" ]; then
docker run -d --name $BOX -p 127.0.0.1:$P:5432 -e POSTGRES_HOST_AUTH_METHOD=trust postgres:16 >/dev/null || exit 1
for _ in $(seq 60); do docker exec $BOX pg_isready -q -h 127.0.0.1 -U postgres && break; sleep 1; done
fi
node scripts/local-stack.mjs --reset >"$OUT/stack.log" 2>&1 & S=$!
for _ in $(seq 180); do grep -q "API stand-in" "$OUT/stack.log" && break; sleep 1; done; tail -2 "$OUT/stack.log"
node scripts/seed-test-member.mjs || exit 1
for f in facts sources; do sql -v ON_ERROR_STOP=1 <scripts/real-ai-test/$f.sql || exit 1; done
[ -n "${NO_BOOKS-}" ] || DATABASE_URL=$DB node --no-warnings scripts/real-ai-test/books.mjs || exit 1 # the official rulebooks, as Admin > Knowledge sources would load them
for kv in ${SETTINGS-}; do sql -c "update horsegpt.system_settings set value='${kv#*=}'::jsonb where key='${kv%%=*}'" || exit 1; done # e.g. SETTINGS="chat_check_review_thinks=true"
REGISTRY_PORT=54392 node scripts/real-ai-test/registry.mjs & R=$!
# a key, if the server wants one, goes from its file straight to the app and is never shown
OLLAMA_API_KEY="$([ -n "${AI_KEY_FILE-}" ] && cat "$AI_KEY_FILE" || echo local)" OLLAMA_BASE_URL=$DOOR MOCK_AI_BASE_URL=$DOOR OLLAMA_MODEL_FAST=$M OLLAMA_MODEL_TOOLS=$M \
  OLLAMA_MODEL_DEEP=$M OLLAMA_MODEL_VISION=$M REGISTRY_SUPABASE_URL=http://127.0.0.1:54392 REGISTRY_PUBLISHABLE_KEY=test HORSE_LOOKUP_KEY=test \
  npx next dev -H 127.0.0.1 -p 3100 >"$OUT/app.log" 2>&1 & A=$!
APP=http://127.0.0.1:3100 OUT=$OUT LIMIT=${LIMIT:-100} IDS=${IDS-} node scripts/real-ai-test/ask.mjs
