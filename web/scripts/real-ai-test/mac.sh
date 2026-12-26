#!/bin/bash
# One-off test on the owner's own Mac, never merged: asks the questions with the AI and web search behind the closed door
# (scripts/mac_ai), against a throwaway database in its own container. Nothing here has an address or key of the live
# app. Usage: [IDS=1,2,3] [LIMIT=100] bash scripts/real-ai-test/mac.sh <folder for the answers>
set -u; cd "$(dirname "$0")/../.."; OUT=${1:?folder for the answers}; mkdir -p "$OUT"
P=${TEST_PG_PORT:-55434}; BOX=horsegpt-ai-test-pg; DB=postgresql://postgres@127.0.0.1:$P/horsegpt_test; DOOR=http://127.0.0.1:8020/v1
export CRON_SECRET="$(openssl rand -hex 24)" APP=http://127.0.0.1:3100 # made up for this run only
export NEXT_TELEMETRY_DISABLED=1 LOCAL_DB_URL=$DB TEST_DATABASE_URL=$DB LOCAL_STACK_PORT=54391 LOCAL_STORAGE_DIR=$OUT/storage \
  NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54391 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=local-anon-key SUPABASE_SECRET_KEY=local-service-key
S=; A=; R=
finish() { [ -n "$A" ] && pkill -P "$A" 2>/dev/null; kill $A $S $R 2>/dev/null; docker rm -f $BOX >/dev/null 2>&1; }
trap finish EXIT
docker run -d --name $BOX -p 127.0.0.1:$P:5432 -e POSTGRES_HOST_AUTH_METHOD=trust postgres:16 >/dev/null || exit 1
for _ in $(seq 60); do docker exec $BOX pg_isready -q -h 127.0.0.1 -U postgres && break; sleep 1; done
node scripts/local-stack.mjs --reset >"$OUT/stack.log" 2>&1 & S=$!
for _ in $(seq 180); do grep -q "API stand-in" "$OUT/stack.log" && break; sleep 1; done; tail -2 "$OUT/stack.log"
node scripts/seed-test-member.mjs || exit 1
for f in facts sources; do docker exec -i $BOX psql -q -U postgres -d horsegpt_test -v ON_ERROR_STOP=1 <scripts/real-ai-test/$f.sql || exit 1; done
[ -n "${NO_BOOKS-}" ] || DATABASE_URL=$DB node --no-warnings scripts/real-ai-test/books.mjs || exit 1 # the official rulebooks, as Admin > Knowledge sources would load them
for kv in ${SETTINGS-}; do docker exec -i $BOX psql -q -U postgres -d horsegpt_test -c "update horsegpt.system_settings set value='${kv#*=}'::jsonb where key='${kv%%=*}'" || exit 1; done # e.g. SETTINGS="chat_check_review_thinks=true"
REGISTRY_PORT=54392 node scripts/real-ai-test/registry.mjs & R=$!
M=ornith-1.5-122b # the key goes from its file straight to the app and is never shown
OLLAMA_API_KEY="$(cat "$HOME/.horsegpt-mac-ai/key")" OLLAMA_BASE_URL=$DOOR MOCK_AI_BASE_URL=$DOOR OLLAMA_MODEL_FAST=$M OLLAMA_MODEL_TOOLS=$M \
  OLLAMA_MODEL_DEEP=$M OLLAMA_MODEL_VISION=$M REGISTRY_SUPABASE_URL=http://127.0.0.1:54392 REGISTRY_PUBLISHABLE_KEY=test HORSE_LOOKUP_KEY=test \
  npx next dev -H 127.0.0.1 -p 3100 >"$OUT/app.log" 2>&1 & A=$!
[ -n "${ONLY_PAPER-}" ] || APP=http://127.0.0.1:3100 OUT=$OUT LIMIT=${LIMIT:-100} IDS=${IDS-} node scripts/real-ai-test/ask.mjs
[ -z "${PAPER-}" ] || node scripts/real-ai-test/paper.mjs # PAPER=1: reads one made-up paper through the timed job as well
