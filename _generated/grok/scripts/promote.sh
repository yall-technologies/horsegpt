#!/usr/bin/env bash
# Copy a file from Grok outbox/inbox into a real HorseGPT folder (YOU run this).
# Agents propose; you promote. Keeps ownership clear.
#
# Usage:
#   ./promote.sh outbox/proposal.md 03-product/
#   ./promote.sh inbox/note.md 00-inbox/
#   ./promote.sh charters/ANDY-OS.md ~/ai/andy/ANDY-OS.md

set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=paths.sh
source "$SCRIPT_DIR/paths.sh"

if [[ $# -lt 2 ]]; then
  echo "Usage: $0 <source-relative-to-grok-zone> <dest-dir-or-file>"
  echo "Example: $0 outbox/foo.md 03-product/"
  exit 1
fi

SRC_REL="$1"
DEST="$2"

# Resolve source
if [[ -f "$SRC_REL" ]]; then
  SRC="$SRC_REL"
elif [[ -f "$GROK_ZONE/$SRC_REL" ]]; then
  SRC="$GROK_ZONE/$SRC_REL"
else
  echo "error: source not found: $SRC_REL" >&2
  exit 1
fi

# Resolve dest relative to HorseGPT if not absolute
if [[ "$DEST" != /* ]]; then
  DEST="$HORSEGPT_ROOT/$DEST"
fi

if [[ -d "$DEST" ]]; then
  DEST_FILE="$DEST/$(basename "$SRC")"
else
  DEST_FILE="$DEST"
  mkdir -p "$(dirname "$DEST_FILE")"
fi

if [[ -e "$DEST_FILE" ]]; then
  BACKUP="${DEST_FILE}.bak.$(date +%Y%m%d-%H%M%S)"
  cp "$DEST_FILE" "$BACKUP"
  echo "Backed up existing -> $BACKUP"
fi

cp "$SRC" "$DEST_FILE"
echo "Promoted:"
echo "  from: $SRC"
echo "  to:   $DEST_FILE"
