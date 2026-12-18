#!/usr/bin/env bash
# HorseGPT gate: prints raw output of every check and exits non-zero if any fails.
# Usage: bash scripts/gate.sh            whole app
#        bash scripts/gate.sh chat-ai    lint scoped to web/src/features/chat-ai (types,
#                                        boundaries, weakening scan and three-way match stay full)
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WEB="$ROOT/web"
SCOPE="${1:-}"
FAILED=()

run() { # run <name> <command...>
  local name="$1"; shift
  echo; echo "===== $name: $*"
  if "$@"; then echo "----- $name: PASS"; else echo "----- $name: FAIL (exit $?)"; FAILED+=("$name"); fi
}

weakening_scan() { # no switched-off checks may help anything pass
  ! grep -rnE "eslint-disable|@ts-ignore|@ts-nocheck|@ts-expect-error|\b(test|it|describe)\.(skip|only)\b" \
    --include='*.ts' --include='*.tsx' --include='*.js' --include='*.mjs' --include='*.cjs' \
    --exclude-dir=node_modules --exclude-dir=.next --exclude-dir=eslint "$WEB"
}

three_way() { (cd "$ROOT" && python3 scripts/three_way_match.py); } # needs repo root + GitHub secrets

cd "$WEB" || exit 2
[ -d node_modules ] || npm ci --no-audit --no-fund

LINT_TARGET="."
if [ -n "$SCOPE" ]; then
  LINT_TARGET="src/features/$SCOPE"
  [ -d "$LINT_TARGET" ] || { echo "No mini-app folder $LINT_TARGET"; exit 2; }
fi
CRUISE=(app components lib proxy.ts); [ -d src ] && [ -n "$(ls -A src 2>/dev/null)" ] && CRUISE+=(src)

run "typescript" npx tsc --noEmit --pretty false
run "eslint" npx eslint --max-warnings 0 "$LINT_TARGET"
run "boundaries" npx depcruise "${CRUISE[@]}" --config .dependency-cruiser.cjs
run "weakening-scan" weakening_scan
run "three-way-match" three_way

echo
if [ ${#FAILED[@]} -eq 0 ]; then echo "GATE: PASS"; exit 0; fi
echo "GATE: FAIL (${FAILED[*]})"; exit 1
