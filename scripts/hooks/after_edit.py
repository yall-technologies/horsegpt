#!/usr/bin/env python3
"""afterFileEdit hook. Reads the documented JSON input and runs the matching guard.

Docs: https://cursor.com/docs/agent/hooks
Input: file_path, edits[{old_string, new_string}].
The docs list no output fields for this event. The script writes {} and exits 0 when the guard passes.
A guard miss exits 2 so failClosed can refuse the turn.
"""
from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def guard_for(path: str) -> list[str]:
    text = path.replace("\\", "/")
    if text.endswith((".md", ".mdx", ".markdown")):
        return ["python3", "scripts/no_md.py"]
    if "/migrations/" in text and text.endswith(".sql"):
        return ["python3", "scripts/starter/new_table_guard.py"]
    if text.endswith((".py", ".sh")):
        return ["python3", "scripts/line_law.py"]
    if text.endswith((".ts", ".tsx")):
        return ["node", "web/scripts/magic-numbers.mjs"]
    return ["python3", "scripts/no_md.py"]


def main() -> int:
    raw = json.load(sys.stdin)
    path = str(raw.get("file_path") or "")
    edits = raw.get("edits") or []
    if not isinstance(edits, list):
        json.dump({}, sys.stdout)
        sys.stdout.write("\n")
        return 2
    run = subprocess.run(guard_for(path), cwd=ROOT, capture_output=True, text=True)
    json.dump({}, sys.stdout)
    sys.stdout.write("\n")
    if run.returncode != 0:
        sys.stderr.write(run.stdout + run.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
