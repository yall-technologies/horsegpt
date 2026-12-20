#!/usr/bin/env python3
"""Prove each guard obeys its switch and rule rows. Needs DATABASE_URL on a migrated throwaway database."""
from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
URL = os.environ.get("DATABASE_URL")
if not URL:
    print("guard rows test: DATABASE_URL is required")
    sys.exit(1)


def psql(sql: str, **vars: str) -> None:
    cmd = ["psql", URL, "-v", "ON_ERROR_STOP=1"]
    for k, v in vars.items():
        cmd.extend(["-v", f"{k}={v}"])
    run = subprocess.run(cmd, input=sql, capture_output=True, text=True)
    if run.returncode != 0:
        raise SystemExit(run.stderr or run.stdout)


def run_guard(args: list[str]) -> subprocess.CompletedProcess[str]:
    return subprocess.run(args, cwd=ROOT, capture_output=True, text=True, env=os.environ.copy())


def set_switch(key: str, on: bool) -> None:
    if key not in {"guard_no_md", "guard_new_tables", "guard_line_law", "guard_bare_numbers"}:
        raise SystemExit(f"bad switch {key}")
    sql = "update horsegpt.feature_flags set enabled = true where key = :'key'"
    if not on:
        sql = "update horsegpt.feature_flags set enabled = false where key = :'key'"
    psql(sql, key=key)


def set_rule(key: str, mode: str) -> None:
    allowed_keys = {"rule_no_md", "rule_uuid_everywhere", "rule_line_law", "rule_bare_numbers"}
    if key not in allowed_keys or mode not in {"block", "warn", "off"}:
        raise SystemExit(f"bad rule {key} {mode}")
    psql("update horsegpt.system_settings set value = to_jsonb(:'mode'::text) where key = :'key'", key=key, mode=mode)


def check(name: str, ok: bool, detail: str) -> None:
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f": {detail}"))
    if not ok:
        raise SystemExit(1)


def prove(label: str, switch: str, rule: str, cmd: list[str], plant, unplant) -> None:
    plant()
    try:
        set_switch(switch, True)
        set_rule(rule, "block")
        blocked = run_guard(cmd)
        check(f"{label} block", blocked.returncode != 0, blocked.stdout + blocked.stderr)
        set_rule(rule, "warn")
        warned = run_guard(cmd)
        check(f"{label} warn", warned.returncode == 0, warned.stdout + warned.stderr)
        set_switch(switch, False)
        set_rule(rule, "block")
        skipped = run_guard(cmd)
        check(f"{label} switch off", skipped.returncode == 0, skipped.stdout + skipped.stderr)
    finally:
        unplant()
        set_switch(switch, True)
        set_rule(rule, "block")


def main() -> int:
    md = ROOT / "guard-rows-test.md"
    mig = ROOT / "web" / "supabase" / "migrations" / "20261220999999_guard_rows_test.sql"
    long_py = ROOT / "scripts" / "starter" / "guard_rows_long.py"

    prove(
        "no_md",
        "guard_no_md",
        "rule_no_md",
        ["python3", "scripts/no_md.py"],
        lambda: md.write_text("x\n"),
        lambda: md.unlink(missing_ok=True),
    )
    prove(
        "new_table",
        "guard_new_tables",
        "rule_uuid_everywhere",
        ["python3", "scripts/starter/new_table_guard.py"],
        lambda: mig.write_text("create table horsegpt.guard_rows_bad (\n  n int primary key\n);\n"),
        lambda: mig.unlink(missing_ok=True),
    )
    prove(
        "line_law",
        "guard_line_law",
        "rule_line_law",
        ["python3", "scripts/line_law.py"],
        lambda: long_py.write_text("\n".join(f"x{i} = {i}" for i in range(301)) + "\n"),
        lambda: long_py.unlink(missing_ok=True),
    )

    set_switch("guard_bare_numbers", True)
    set_rule("rule_bare_numbers", "block")
    # The ratchet may already be over its ceiling on this tree. Switch off must still pass.
    set_switch("guard_bare_numbers", False)
    off = run_guard(["node", "web/scripts/magic-numbers.mjs"])
    check("bare_numbers switch off", off.returncode == 0, off.stdout + off.stderr)
    set_switch("guard_bare_numbers", True)
    set_rule("rule_bare_numbers", "warn")
    warn = run_guard(["node", "web/scripts/magic-numbers.mjs"])
    check("bare_numbers warn", warn.returncode == 0, warn.stdout + warn.stderr)
    set_rule("rule_bare_numbers", "block")
    print("guard rows test: all named cases passed")
    return 0


if __name__ == "__main__":
    sys.exit(main())
