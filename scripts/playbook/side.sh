#!/usr/bin/env bash
# Runs one piece of a web-ci.yml job beside its next steps, and waits for it later. A piece that fails turns the
# waiting step red, and its words are shown there either way.
# Usage: side.sh start <name> <command> [words...]      side.sh wait <name>
set -euo pipefail
said="/tmp/side-$2"
case "$1" in
  start)
    shift 2
    (
      code=0
      "$@" > "$said.log" 2>&1 || code=$?
      echo "took $SECONDS s" >> "$said.log"
      echo "$code" > "$said.code"
    ) &
    ;;
  wait)
    until [ -s "$said.code" ]; do sleep 0.2; done
    cat "$said.log"
    exit "$(cat "$said.code")"
    ;;
  *) echo "start or wait, not $1"; exit 2 ;;
esac
