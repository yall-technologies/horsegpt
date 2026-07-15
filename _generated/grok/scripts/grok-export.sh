#!/usr/bin/env bash
# Bundle latest Grok outputs into a timestamped zip for Cursor / handoff.
#
# Usage:
#   ./grok-export.sh              # zip entire grok zone (default)
#   ./grok-export.sh inbox        # only inbox
#   ./grok-export.sh charters skills
#   ./grok-export.sh --name andy-pack charters kanban

set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=paths.sh
source "$SCRIPT_DIR/paths.sh"

NAME=""
DIRS=()

while [[ $# -gt 0 ]]; do
  case "$1" in
    --name|-n)
      NAME="${2:-}"
      shift 2
      ;;
    -h|--help)
      sed -n '2,12p' "$0"
      exit 0
      ;;
    *)
      DIRS+=("$1")
      shift
      ;;
  esac
done

mkdir -p "$GROK_EXPORTS"
STAMP="$(date +%Y%m%d-%H%M%S)"
NAME="${NAME:-grok-bundle}"
ZIP="$GROK_EXPORTS/${NAME}-${STAMP}.zip"

cd "$GROK_ZONE"

if [[ ${#DIRS[@]} -eq 0 ]]; then
  # Full zone minus nested exports (avoid zip-in-zip blowup)
  zip -r "$ZIP" . \
    -x "exports/*" \
    -x "*.DS_Store" \
    -x "**/.DS_Store"
else
  for d in "${DIRS[@]}"; do
    if [[ ! -e "$d" ]]; then
      echo "warn: missing path: $d" >&2
      continue
    fi
  done
  zip -r "$ZIP" "${DIRS[@]}" -x "*.DS_Store" -x "**/.DS_Store"
fi

echo "Exported: $ZIP"
ls -lh "$ZIP"
# Also write a latest pointer
ln -sfn "$(basename "$ZIP")" "$GROK_EXPORTS/latest.zip"
echo "Pointer:  $GROK_EXPORTS/latest.zip -> $(basename "$ZIP")"
