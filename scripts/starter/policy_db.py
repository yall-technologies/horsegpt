"""Read guard switches and rule modes from the database rows. Missing URL or row is a fail."""
from __future__ import annotations

import os
import re
import subprocess

KEY = re.compile(r"^[a-z][a-z0-9_]{1,60}$")


class PolicyError(Exception):
    pass


def _psql(sql: str, **values: str) -> str:
    """Runs one query. `values` fill its :'name' places, quoted by psql itself."""
    url = os.environ.get("DATABASE_URL") or os.environ.get("SUPABASE_DB_URL_READONLY")
    if not url:
        raise PolicyError("DATABASE_URL is required to read policy rows")
    settings = [part for name, value in values.items() for part in ("-v", f"{name}={value}")]
    command = ["psql", url, "-v", "ON_ERROR_STOP=1", *settings, "-qtA"]
    run = subprocess.run(command, input=sql, capture_output=True, text=True)
    if run.returncode != 0:
        raise PolicyError(run.stderr.strip() or "policy query failed")
    return run.stdout.strip()


def switch_on(key: str) -> bool:
    if not KEY.match(key):
        raise PolicyError(f"bad switch key {key}")
    raw = _psql(f"select horsegpt.starter_switch_on('{key}')")
    if raw not in {"t", "f", "true", "false"}:
        raise PolicyError(f"switch {key} did not return a boolean")
    return raw in {"t", "true"}


def rule_mode(key: str) -> str:
    if not KEY.match(key):
        raise PolicyError(f"bad rule key {key}")
    raw = _psql(f"select horsegpt.starter_rule_mode('{key}')")
    if raw not in {"block", "warn", "off"}:
        raise PolicyError(f"rule {key} mode {raw!r} is not block, warn or off")
    return raw


def number(key: str) -> int:
    if not KEY.match(key):
        raise PolicyError(f"bad setting key {key}")
    raw = _psql(
        "select value #>> '{}' from horsegpt.system_settings where key = :'key' and value_kind = 'integer'", key=key
    )
    if not raw.isdigit():
        raise PolicyError(f"setting {key} is missing or not a whole number")
    return int(raw)


def decide(switch_key: str, rule_key: str, problems: list[str]) -> int:
    try:
        on = switch_on(switch_key)
        mode = rule_mode(rule_key)
    except PolicyError as exc:
        print(f"policy rows: FAIL {exc}")
        return 1
    if not on or mode == "off":
        print(f"{switch_key}/{rule_key}: check off")
        return 0
    for p in problems:
        print(p)
    if not problems:
        return 0
    if mode == "warn":
        print(f"{rule_key}: warn, {len(problems)} problem(s)")
        return 0
    print(f"{rule_key}: block, {len(problems)} problem(s)")
    return 1
