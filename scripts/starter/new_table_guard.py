#!/usr/bin/env python3
"""New-table guard. Reads guard_new_tables and rule_uuid_everywhere from the database rows."""
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from policy_db import decide

ROOT = Path(__file__).resolve().parents[2]
MIGRATIONS = ROOT / "web" / "supabase" / "migrations"
REBUILD_START = "20261220000000"
TABLE = re.compile(r"create table (?:if not exists )?([\w.]+)\s*\((.*?)\n\);", re.S | re.I)
UUID_PK = re.compile(r"\buuid\b[^,\n]*primary key|primary key[^,\n]*\buuid\b|id uuid primary key", re.I)
RLS = re.compile(r"alter table (?:only )?([\w.]+) enable row level security", re.I)
FORCE = re.compile(r"alter table (?:only )?([\w.]+) force row level security", re.I)


def problems() -> list[str]:
    found: list[str] = []
    for f in sorted(MIGRATIONS.glob("*.sql")):
        if f.name[:14] < REBUILD_START:
            continue
        text = f.read_text()
        secured = {m.group(1).split(".")[-1] for m in RLS.finditer(text)}
        forced = {m.group(1).split(".")[-1] for m in FORCE.finditer(text)}
        for m in TABLE.finditer(text):
            name, body = m.group(1), m.group(2)
            short = name.split(".")[-1]
            if not UUID_PK.search(body):
                found.append(f"{f.name}: {name} has no UUID primary key")
            if short not in secured and name not in secured:
                found.append(f"{f.name}: {name} does not enable row level security")
            if short not in forced and name not in forced:
                found.append(f"{f.name}: {name} does not force row level security")
    return found


def main() -> int:
    found = problems()
    print(f"new-table guard scan: {len(found)} problem(s)")
    return decide("guard_new_tables", "rule_uuid_everywhere", found)


if __name__ == "__main__":
    sys.exit(main())
