#!/usr/bin/env bash
# HorseGPT gate: prints raw output of every check and exits non-zero if any fails.
# Covers every language in the repo: TypeScript/JavaScript (tsc, eslint, boundaries), Supabase server
# functions (deno check), Python (ruff), Python/shell 300-line law, one-language law, and the three-way match.
# Usage: bash scripts/gate.sh            whole app
#        bash scripts/gate.sh chat-ai    lint scoped to web/src/features/chat-ai (types,
#                                        boundaries, weakening scan and three-way match stay full)
# GATE_PART=code or GATE_PART=match runs one half, so GitHub shows them apart; both must be green. Unset runs all.
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WEB="$ROOT/web"
SCOPE="${1:-}"
PART="${GATE_PART:-all}"
case "$PART" in all|code|match) ;; *) echo "GATE_PART must be code or match"; exit 2 ;; esac
FAILED=()

run() { # run <name> <command...>
  local name="$1"; shift
  echo; echo "===== $name: $*"
  if "$@"; then echo "----- $name: PASS"; else echo "----- $name: FAIL (exit $?)"; FAILED+=("$name"); fi
}

weakening_scan() { # no switched-off checks may help anything pass
  ! grep -rnE "eslint-disable|@ts-ignore|@ts-nocheck|@ts-expect-error|\b(test|it|describe)\.(skip|only)\b|# *noqa|# *type: *ignore" \
    --include='*.ts' --include='*.tsx' --include='*.js' --include='*.mjs' --include='*.cjs' --include='*.py' \
    --exclude-dir=node_modules --exclude-dir=.next --exclude-dir=eslint "$ROOT"
}

three_way() { (cd "$ROOT" && python3 scripts/three_way_match.py); } # needs repo root + GitHub secrets

cd "$WEB" || exit 2
code_checks() {
[ -d node_modules ] || npm ci --no-audit --no-fund
command -v ruff >/dev/null || pip install -q ruff

LINT_TARGET="."
if [ -n "$SCOPE" ]; then
  LINT_TARGET="src/features/$SCOPE"
  [ -d "$LINT_TARGET" ] || { echo "No mini-app folder $LINT_TARGET"; exit 2; }
fi
CRUISE=(app components lib proxy.ts); [ -d src ] && [ -n "$(ls -A src 2>/dev/null)" ] && CRUISE+=(src)

run "typescript" npx tsc --noEmit --pretty false
run "eslint" npx eslint --max-warnings 0 "$LINT_TARGET"
run "boundaries" npx depcruise "${CRUISE[@]}" --config .dependency-cruiser.cjs
run "client-doors" python3 "$ROOT/scripts/client_door.py"
run "server-functions" npx deno check supabase/functions/*/index.ts
run "python-lint" ruff check "$ROOT"
run "manifests" python3 "$ROOT/scripts/manifest_check.py"
run "events" python3 "$ROOT/scripts/events_check.py"
run "policy" python3 "$ROOT/scripts/policy_check.py"
run "policy-test" python3 "$ROOT/scripts/playbook/policy_check_test.py"
run "catalog" python3 "$ROOT/scripts/blueprint/catalog_ts.py" --check
run "dead-ends-growth-test" python3 "$ROOT/scripts/deadends/growth_test.py"
run "app-map-test" python3 "$ROOT/scripts/blueprint/app_map_test.py"
run "pinned-apps-guard" python3 "$ROOT/scripts/pinned_apps_guard.py"
run "language-law" python3 "$ROOT/scripts/language_law.py"
run "no-md-files" bash -c "cd \"$ROOT\" && python3 scripts/no_md.py"
run "sharding" python3 "$ROOT/scripts/shard_check.py"
run "new-table-guard" python3 "$ROOT/scripts/starter/new_table_guard.py"
# Once the shared database functions are joined from the apps' own lists, nothing may drop out of them again.
if compgen -G "supabase/migrations/*_horsegpt_app_parts_joined.sql" >/dev/null; then
  run "app-parts-guard" python3 "$ROOT/scripts/app_parts_guard.py"
  run "app-parts-guard-test" python3 "$ROOT/scripts/app_parts_guard_test.py"
fi
run "guard-rows-test" python3 "$ROOT/scripts/starter/guard_rows_test.py"
run "proof-open" python3 "$ROOT/scripts/starter/proof_open.py"
run "hook-block-test" python3 "$ROOT/scripts/hooks/hook_block_test.py"
run "clock-test" python3 "$ROOT/.github/clock/clock_test.py"
run "bare-numbers" node scripts/magic-numbers.mjs
run "line-law-py-sh" python3 "$ROOT/scripts/line_law.py"
run "bloat-guard" python3 "$ROOT/scripts/bloat_guard.py"
run "weakening-scan" weakening_scan
}
[ "$PART" = match ] || code_checks
[ "$PART" = code ] || run "three-way-match" three_way

echo
if [ ${#FAILED[@]} -eq 0 ]; then echo "GATE: PASS"; exit 0; fi
echo "GATE: FAIL (${FAILED[*]})"; exit 1
