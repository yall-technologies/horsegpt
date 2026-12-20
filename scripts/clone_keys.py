#!/usr/bin/env python3
"""Ask for starter keys, write a gitignored env file, and never print a value."""
from __future__ import annotations

import getpass
import os
import sys
from pathlib import Path

KEYS = Path(__file__).resolve().parents[1] / ".blueprint" / "starter" / "keys.yaml"
WRITE_TO = ".env.starter"
IGNORE_LINE = ".env.starter"


def parse_keys(text: str) -> list[dict[str, str]]:
    rows: list[dict[str, str]] = []
    current: dict[str, str] | None = None
    for raw in text.splitlines():
        line = raw.split("#", 1)[0].rstrip()
        if not line.strip():
            continue
        stripped = line.strip()
        if stripped.startswith("- name:"):
            if current:
                rows.append(current)
            current = {"name": stripped.split(":", 1)[1].strip()}
            continue
        if current is None or ":" not in stripped:
            continue
        key, value = stripped.split(":", 1)
        current[key.strip()] = value.strip()
    if current:
        rows.append(current)
    if not rows:
        raise SystemExit("keys.yaml lists no keys")
    return rows


def load_keys() -> list[dict[str, str]]:
    if not KEYS.is_file():
        raise SystemExit("keys.yaml is missing")
    return parse_keys(KEYS.read_text())


def truthy(row: dict[str, str], field: str) -> bool:
    return row.get(field, "no") == "yes"


def read_existing(path: Path) -> dict[str, str]:
    found: dict[str, str] = {}
    if not path.is_file():
        return found
    for raw in path.read_text().splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        name, value = line.split("=", 1)
        found[name] = value
    return found


def ask_value(row: dict[str, str]) -> str:
    prompt = f"{row['name']} ({row.get('why', row['group'])}): "
    if truthy(row, "secret"):
        return getpass.getpass(prompt).strip()
    return input(prompt).strip()


def collect(rows: list[dict[str, str]], existing: dict[str, str], ask: bool) -> dict[str, str]:
    got: dict[str, str] = {}
    missing: list[str] = []
    for row in rows:
        name = row["name"]
        value = os.environ.get(name, "").strip() or existing.get(name, "").strip()
        if not value and ask and sys.stdin.isatty():
            value = ask_value(row)
        if value:
            got[name] = value
        elif truthy(row, "required"):
            missing.append(name)
    if missing:
        print("missing required keys:")
        for name in missing:
            print(f"  {name}")
        raise SystemExit(1)
    return got


def write_env(path: Path, values: dict[str, str]) -> None:
    lines = ["# Starter keys for this clone. Never commit this file."]
    for name, value in values.items():
        lines.append(f"{name}={value}")
    path.write_text("\n".join(lines) + "\n")
    path.chmod(0o600)


def ensure_ignored(target: Path) -> None:
    gitignore = target / ".gitignore"
    text = gitignore.read_text() if gitignore.is_file() else ""
    if IGNORE_LINE not in text.splitlines() and f"**/{IGNORE_LINE}" not in text.splitlines():
        prefix = "" if not text or text.endswith("\n") else "\n"
        gitignore.write_text(text + prefix + IGNORE_LINE + "\n")


def install_keys(target: Path, ask: bool = True) -> dict[str, str]:
    rows = load_keys()
    dest = target / WRITE_TO
    values = collect(rows, read_existing(dest), ask)
    write_env(dest, values)
    web = target / "web"
    if web.is_dir():
        write_env(web / ".env.local", values)
    ensure_ignored(target)
    print(f"wrote {len(values)} key names to {WRITE_TO}")
    return values
