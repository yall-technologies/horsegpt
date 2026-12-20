#!/usr/bin/env python3
"""stop hook. Reads the documented JSON input and refuses to end a turn while gate.sh is red.

Docs: https://cursor.com/docs/agent/hooks
Input: status ("completed" | "aborted" | "error"), loop_count.
Output: optional followup_message. A non-empty followup_message keeps the agent iterating.
"""
from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def main() -> int:
    raw = json.load(sys.stdin)
    status = str(raw.get("status") or "")
    json_out: dict[str, str] = {}
    if status != "completed":
        json.dump(json_out, sys.stdout)
        sys.stdout.write("\n")
        return 0
    run = subprocess.run(["bash", str(ROOT / "scripts" / "gate.sh")], cwd=ROOT, capture_output=True, text=True)
    if run.returncode != 0:
        tail = (run.stdout + "\n" + run.stderr).strip().splitlines()[-25:]
        json_out["followup_message"] = "gate.sh is red. Fix the misses before stopping.\n" + "\n".join(tail)
    json.dump(json_out, sys.stdout)
    sys.stdout.write("\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
