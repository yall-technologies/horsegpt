#!/usr/bin/env bash
# Watch the Grok write zone and print changes (run inside Cursor terminal).
#
# Usage:
#   ./grok-watch.sh              # poll every 2s (no deps)
#   ./grok-watch.sh --interval 5
#
# macOS: uses pure bash polling (no fswatch required).
# Stop with Ctrl+C.

set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=paths.sh
source "$SCRIPT_DIR/paths.sh"

INTERVAL=2
while [[ $# -gt 0 ]]; do
  case "$1" in
    --interval|-i)
      INTERVAL="${2:-2}"
      shift 2
      ;;
    -h|--help)
      sed -n '2,12p' "$0"
      exit 0
      ;;
    *)
      echo "Unknown arg: $1" >&2
      exit 1
      ;;
  esac
done

STATE_DIR="${TMPDIR:-/tmp}/grok-watch-$$"
mkdir -p "$STATE_DIR"
SNAPSHOT="$STATE_DIR/snapshot.txt"
PREV="$STATE_DIR/prev.txt"

snapshot() {
  # path + mtime + size — stable enough for agent drops
  find "$GROK_ZONE" \
    -type f \
    ! -path '*/exports/*' \
    ! -name '.DS_Store' \
    -print0 2>/dev/null \
    | xargs -0 stat -f '%m %z %N' 2>/dev/null \
    | sort > "$1"
}

echo "Watching: $GROK_ZONE"
echo "Interval: ${INTERVAL}s  |  Ctrl+C to stop"
echo "────────────────────────────────────────"
snapshot "$PREV"
echo "[$(date '+%H:%M:%S')] baseline: $(wc -l < "$PREV" | tr -d ' ') files"

trap 'rm -rf "$STATE_DIR"; echo; echo "Stopped."; exit 0' INT TERM

while true; do
  sleep "$INTERVAL"
  snapshot "$SNAPSHOT"
  if ! cmp -s "$PREV" "$SNAPSHOT"; then
    echo
    echo "[$(date '+%H:%M:%S')] change detected"
    # New or modified files
    if command -v diff >/dev/null 2>&1; then
      # Show lines only in new snapshot (added/changed)
      comm -13 <(cut -d' ' -f3- "$PREV" | sort) <(cut -d' ' -f3- "$SNAPSHOT" | sort) \
        | while read -r path; do
            [[ -z "$path" ]] && continue
            rel="${path#$GROK_ZONE/}"
            echo "  +/Δ  $rel"
          done
      # Removed
      comm -23 <(cut -d' ' -f3- "$PREV" | sort) <(cut -d' ' -f3- "$SNAPSHOT" | sort) \
        | while read -r path; do
            [[ -z "$path" ]] && continue
            rel="${path#$GROK_ZONE/}"
            echo "  −    $rel"
          done
    fi
    # macOS notification if available
    if command -v osascript >/dev/null 2>&1; then
      osascript -e 'display notification "Grok wrote files — check _generated/grok/" with title "Grok ↔ Cursor"' 2>/dev/null || true
    fi
    cp "$SNAPSHOT" "$PREV"
  fi
done
