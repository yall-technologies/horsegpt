#!/usr/bin/env python3
"""Print skip, warn or block for one guard. Used by the bare-number ratchet."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from policy_db import PolicyError, rule_mode, switch_on

if len(sys.argv) != 3:
    print("usage: guard_mode.py <switch> <rule>")
    sys.exit(1)
try:
    on = switch_on(sys.argv[1])
    mode = rule_mode(sys.argv[2])
except PolicyError as exc:
    print(f"policy rows: FAIL {exc}")
    sys.exit(1)
if not on or mode == "off":
    print("off")
    sys.exit(0)
print(mode)
