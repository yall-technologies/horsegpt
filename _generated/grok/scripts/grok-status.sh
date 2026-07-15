#!/usr/bin/env bash
# Quick status of the Grok bridge — what exists, what's new.
#
# Usage: ./grok-status.sh

set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=paths.sh
source "$SCRIPT_DIR/paths.sh"

echo "═══ Grok ↔ Cursor Bridge ═══"
echo
echo "Main:      $GROK_BRIDGE_HOME"
echo "HorseGPT:  $HORSEGPT_ROOT"
echo "Grok zone: $GROK_ZONE"
echo "ANDY OS:   $ANDY_HOME"
echo
echo "Shortcuts:"
echo "  ~/Projects/HorseGPT  -> $(readlink "$HORSEGPT_SHORT" 2>/dev/null || echo 'missing')"
echo "  ~/ai/grok-bridge     -> $(readlink "$GROK_BRIDGE_SHORT" 2>/dev/null || echo 'missing')"
echo

for dir in inbox outbox charters kanban skills exports; do
  path="$GROK_ZONE/$dir"
  count=$(find "$path" -type f ! -name '.DS_Store' 2>/dev/null | wc -l | tr -d ' ')
  latest=$(find "$path" -type f ! -name '.DS_Store' -print0 2>/dev/null \
    | xargs -0 ls -t 2>/dev/null | head -1 || true)
  if [[ -n "$latest" ]]; then
    rel="${latest#$GROK_ZONE/}"
    echo "  $dir/  ($count files)  latest: $rel"
  else
    echo "  $dir/  ($count files)"
  fi
done

echo
if [[ -d "$ANDY_HOME" ]]; then
  andy_count=$(find "$ANDY_HOME" -type f ! -name '.DS_Store' 2>/dev/null | wc -l | tr -d ' ')
  echo "ANDY files: $andy_count under $ANDY_HOME"
  find "$ANDY_HOME" -type f ! -name '.DS_Store' 2>/dev/null | head -20 | sed 's|^|  |'
fi

echo
if [[ -L "$GROK_EXPORTS/latest.zip" ]] || [[ -f "$GROK_EXPORTS/latest.zip" ]]; then
  echo "Latest export: $GROK_EXPORTS/latest.zip"
  ls -lh "$GROK_EXPORTS/latest.zip" 2>/dev/null || true
fi
