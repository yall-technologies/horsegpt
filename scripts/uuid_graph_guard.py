"""Layer 8E self-policing guard. Fails a PR that adds a table without a UUID primary key,
ENABLE+FORCE row security using (select auth.uid()), or a paired UNDO file; a mini-app
manifest missing the graph contract; or a setting-no-editor bypass."""

from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MIG = ROOT / "web" / "supabase" / "migrations"
UNDO = ROOT / "web" / "supabase" / "undo"
FEATS = ROOT / "web" / "src" / "features"
SETTINGS = ROOT / "web" / "src" / "core" / "policy" / "settings.ts"
SWITCHES = ROOT / "web" / "src" / "core" / "policy" / "switches.ts"
ADMIN = ROOT / "web" / "src" / "features"
REBUILD = "20261221001600"
TABLE = re.compile(r"create table (?:if not exists )?([\w.]+)\s*\((.*?)\n\);", re.S | re.I)
UUID_PK = re.compile(r"\buuid\b[^,\n]*primary key|primary key[^,\n]*\buuid\b", re.I)
RLS = re.compile(r"alter table (?:only )?([\w.]+) enable row level security", re.I)
FORCE = re.compile(r"alter table (?:only )?([\w.]+) force row level security", re.I)
AUTH = re.compile(r"\(select auth\.uid\(\)\)")
SETTING_INSERT = re.compile(r"insert into horsegpt\.system_settings[\s\S]*?values([\s\S]*?)on conflict", re.I)
KEY = re.compile(r"\('([a-z0-9_]+)'")
GRAPH_FIELDS = ("ownedNodeTypes", "consumedNodeTypes", "emittedEvents", "graphPathways", "aiTools")


def table_problems() -> list[str]:
    found: list[str] = []
    for path in sorted(MIG.glob("*.sql")):
        if path.name[:14] < REBUILD:
            continue
        text = path.read_text()
        undo = UNDO / f"UNDO_{path.name}"
        if not undo.exists():
            found.append(f"{path.name}: missing paired {undo.name}")
        secured = {m.group(1).split(".")[-1] for m in RLS.finditer(text)}
        forced = {m.group(1).split(".")[-1] for m in FORCE.finditer(text)}
        for match in TABLE.finditer(text):
            name, body = match.group(1), match.group(2)
            short = name.split(".")[-1]
            if not UUID_PK.search(body):
                found.append(f"{path.name}: {name} has no UUID primary key")
            if short not in secured:
                found.append(f"{path.name}: {name} does not enable row level security")
            if short not in forced:
                found.append(f"{path.name}: {name} does not force row level security")
        if TABLE.search(text) and not AUTH.search(text):
            found.append(f"{path.name}: RLS policies must use (select auth.uid())")
    return found


def manifest_problems() -> list[str]:
    found: list[str] = []
    for path in sorted(FEATS.glob("*/manifest.ts")):
        text = path.read_text()
        for field in GRAPH_FIELDS:
            if f"{field}:" not in text:
                found.append(f"{path.parent.name}: manifest missing {field}")
    return found


def setting_problems() -> list[str]:
    found: list[str] = []
    registry = SETTINGS.read_text() + SWITCHES.read_text()
    admin_text = "\n".join(p.read_text() for p in ADMIN.rglob("*.ts*"))
    if "system_settings" not in admin_text:
        found.append("setting-no-editor: system_settings has no Admin Studio editor")
    for path in sorted(MIG.glob("*.sql")):
        if path.name[:14] < REBUILD:
            continue
        for block in SETTING_INSERT.findall(path.read_text()):
            for key in KEY.findall(block):
                if f"{key}:" not in registry:
                    found.append(f"{path.name}: setting {key} missing from core/policy")
    return found


def main() -> int:
    problems = table_problems() + manifest_problems() + setting_problems()
    print(f"uuid graph guard: {len(problems)} problem(s)")
    for item in problems:
        print(item)
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
