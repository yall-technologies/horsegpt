#!/usr/bin/env bash
# Portable lock gate for a cloned project. Exit 1 if a required lock file is missing or a markdown file appears.
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
fail=0
need() {
  if [ ! -e "$ROOT/$1" ]; then
    echo "missing lock file: $1"
    fail=1
  fi
}
need .cursor/hooks.json
need .blueprint/starter/rules.yaml
need .githooks/pre-commit
need .githooks/pre-push
need scripts/hooks/pre_tool.py
need scripts/hooks/stop.py
if ! grep -q '"failClosed": true' "$ROOT/.cursor/hooks.json"; then
  echo "hooks.json is not failClosed"
  fail=1
fi
md=$(git -C "$ROOT" ls-files --cached --others --exclude-standard | grep -E '\.(md|mdx|markdown)$' || true)
if [ -n "$md" ]; then
  echo "$md"
  echo "markdown files are refused"
  fail=1
fi
if [ "$fail" -ne 0 ]; then
  echo "PORTABLE GATE: FAIL"
  exit 1
fi
echo "PORTABLE GATE: PASS"
