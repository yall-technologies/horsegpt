"""Sharding readiness (Kinnon, Dec 19: "ready for sharding"). Rows must be able to live on more than one database
without their ids colliding, so:
  1. New tables (change files from REBUILD_START on) need a primary key that is not a running number
     (no serial, bigserial or identity): use uuid (gen_random_uuid()) or a natural text key.
  2. Older tables with running-number keys may not grow in number (ratchet; lower LEGACY_CEILING when one goes).
  3. Rebuilt app code (web/src) never asks the database for a running number (nextval, currval).
Each app owning its own tables is checked by scripts/manifest_check.py."""

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MIGRATIONS = ROOT / "web" / "supabase" / "migrations"
SRC = ROOT / "web" / "src"
REBUILD_START = "20261219000000"
LEGACY_CEILING = 19
TABLE = re.compile(r"create table (?:if not exists )?([\w.]+)\s*\((.*?)\n\);", re.S | re.I)
SEQUENTIAL = re.compile(r"\b(big)?serial\b|generated (always|by default) as identity", re.I)
PRIMARY = re.compile(r"primary key", re.I)

problems: list[str] = []
legacy = 0
for f in sorted(MIGRATIONS.glob("*.sql")):
    for m in TABLE.finditer(f.read_text()):
        name, body = m.group(1), m.group(2)
        sequential = bool(SEQUENTIAL.search(body))
        if f.name[:14] >= REBUILD_START:
            if sequential:
                problems.append(f"{f.name}: {name} uses a running-number key")
            if not PRIMARY.search(body):
                problems.append(f"{f.name}: {name} has no primary key")
        elif sequential:
            legacy += 1
if legacy > LEGACY_CEILING:
    problems.append(f"older tables with running-number keys: {legacy} (ceiling {LEGACY_CEILING})")
for f in SRC.rglob("*.ts*"):
    if re.search(r"\b(nextval|currval)\s*\(", f.read_text()):
        problems.append(f"{f.relative_to(ROOT)}: asks for a running number")
for p in problems:
    print(p)
print(f"sharding: {legacy} older running-number tables (ceiling {LEGACY_CEILING}), {len(problems)} problem(s)")
sys.exit(1 if problems else 0)
