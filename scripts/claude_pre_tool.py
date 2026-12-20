#!/usr/bin/env python3
"""Claude Code PreToolUse adapter. Reuses the Cursor lock script and exits 2 on deny."""
from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def main() -> int:
    raw = sys.stdin.read()
    run = subprocess.run(
        ["python3", str(ROOT / "scripts" / "hooks" / "pre_tool.py")],
        input=raw,
        capture_output=True,
        text=True,
        cwd=ROOT,
    )
    if run.returncode != 0:
        sys.stderr.write(run.stderr or "lock hook failed\n")
        return 2
    try:
        payload = json.loads(run.stdout or "{}")
    except json.JSONDecodeError:
        sys.stderr.write("lock hook returned invalid JSON\n")
        return 2
    if payload.get("permission") == "deny":
        sys.stderr.write(str(payload.get("agent_message") or "Locked file cannot be edited") + "\n")
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
