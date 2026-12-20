#!/usr/bin/env python3
"""Prove the pre-tool hook blocks a bad edit to a locked file."""
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def call(path: str) -> dict:
    payload = {"tool_name": "Write", "tool_input": {"path": str(ROOT / path), "contents": "nope"}}
    run = subprocess.run(
        ["python3", str(ROOT / "scripts/hooks/pre_tool.py")],
        input=json.dumps(payload),
        capture_output=True,
        text=True,
        cwd=ROOT,
    )
    return json.loads(run.stdout)


def main() -> int:
    blocked = call("scripts/gate.sh")
    allowed = call("web/src/core/hosts.ts")
    print("blocked gate.sh:", json.dumps(blocked))
    print("allowed hosts.ts:", json.dumps(allowed))
    if blocked.get("permission") != "deny":
        print("FAIL: hook did not block gate.sh")
        return 1
    if allowed.get("permission") != "allow":
        print("FAIL: hook blocked an unlocked file")
        return 1
    print("hook block test: PASS")
    return 0


if __name__ == "__main__":
    sys.exit(main())
