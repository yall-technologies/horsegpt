#!/usr/bin/env bash
# Shared paths for Grok ↔ Cursor bridge.
# Source this from other scripts:  source "$(dirname "$0")/paths.sh"

set -euo pipefail

export GROK_BRIDGE_HOME="${GROK_BRIDGE_HOME:-$HOME/Documents/Projects/Main}"
export HORSEGPT_ROOT="${HORSEGPT_ROOT:-$GROK_BRIDGE_HOME/HorseGPT}"
export GROK_ZONE="${GROK_ZONE:-$HORSEGPT_ROOT/_generated/grok}"
export GROK_INBOX="${GROK_INBOX:-$GROK_ZONE/inbox}"
export GROK_OUTBOX="${GROK_OUTBOX:-$GROK_ZONE/outbox}"
export GROK_EXPORTS="${GROK_EXPORTS:-$GROK_ZONE/exports}"
export GROK_CHARTERS="${GROK_CHARTERS:-$GROK_ZONE/charters}"
export GROK_KANBAN="${GROK_KANBAN:-$GROK_ZONE/kanban}"
export GROK_SKILLS="${GROK_SKILLS:-$GROK_ZONE/skills}"
export ANDY_HOME="${ANDY_HOME:-$HOME/ai/andy}"

# Convenience aliases (symlinks created by setup)
export HORSEGPT_SHORT="${HORSEGPT_SHORT:-$HOME/Projects/HorseGPT}"
export GROK_BRIDGE_SHORT="${GROK_BRIDGE_SHORT:-$HOME/ai/grok-bridge}"
