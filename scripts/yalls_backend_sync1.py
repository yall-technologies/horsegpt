#!/usr/bin/env python3
"""SYNC-1 checks for yalls-backend (project wrzrymnfrtfskgvzbkwh). Read-only against live.

  python3 scripts/yalls_backend_sync1.py check   every results migration has UNDO_*.sql and passes the SQL scan
  python3 scripts/yalls_backend_sync1.py match   check, then compare files with live schema_migrations

Live compare uses YALLS_BACKEND_DB_URL_READONLY. When that secret is set, a miss fails the job (fail-closed).
When it is unset, file checks still run and the live compare is skipped so HorseGPT three-way-match stays separate.
Does not apply SQL. Apply goes through scripts/db_apply.py --target yalls-backend after scripts/db_guard.py."""
from __future__ import annotations

import importlib.util
import json
import os
import re
import subprocess
import sys
from datetime import datetime, UTC
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = Path.cwd() if (Path.cwd() / "web" / "supabase" / "results").is_dir() else HERE.parent
MIG_DIR = ROOT / "web" / "supabase" / "results" / "migrations"
UNDO_DIR = ROOT / "web" / "supabase" / "results" / "undo"
FILE_RE = re.compile(r"^(\d{14})_.+\.sql$")
HORSEGPT_MIG = ROOT / "web" / "supabase" / "migrations"

if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))
_spec = importlib.util.spec_from_file_location("db_apply", HERE / "db_apply.py")
if _spec is None or _spec.loader is None:
    raise RuntimeError("could not load scripts/db_apply.py")
db_apply = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(db_apply)


class Failed(Exception):
    pass


def migration_files() -> list[Path]:
    if not MIG_DIR.is_dir():
        raise Failed(f"missing {MIG_DIR.relative_to(ROOT)}")
    files = sorted(p for p in MIG_DIR.iterdir() if FILE_RE.match(p.name))
    if not files:
        raise Failed("yalls-backend has no tracked migration files")
    versions = [FILE_RE.match(p.name).group(1) for p in files]
    if len(versions) != len(set(versions)):
        raise Failed("two yalls-backend files share a version")
    return files


def check_files() -> list[str]:
    problems: list[str] = []
    now = datetime.now(UTC).strftime("%Y%m%d%H%M%S")
    horse = sorted(p.name for p in HORSEGPT_MIG.glob("*.sql"))
    if len(horse) != 28:
        problems.append(f"HorseGPT migrations drifted: {len(horse)} files, expected 28")
    for path in migration_files():
        version = FILE_RE.match(path.name).group(1)
        if version > now:
            problems.append(f"change file {path.name} is dated in the future")
        undo = UNDO_DIR / f"UNDO_{path.name}"
        if not undo.is_file():
            problems.append(f"{path.name} has no undo file (expected {undo.relative_to(ROOT)})")
        try:
            db_apply.refuse_destructive(path.name, db_apply.unwrap(path))
        except db_apply.Refused as err:
            problems.append(str(err))
    return problems


def file_versions() -> list[str]:
    return [FILE_RE.match(p.name).group(1) for p in migration_files()]


def live_versions(url: str) -> list[str]:
    out = subprocess.check_output(
        ["psql", url, "-X", "-At", "-v", "ON_ERROR_STOP=1", "-c",
         "select version from supabase_migrations.schema_migrations order by version"],
        text=True,
    )
    return [v for v in out.split() if v]


def match_lists(files: list[str], live: list[str]) -> list[str]:
    if files == live:
        return []
    missing_live = [v for v in files if v not in live]
    missing_file = [v for v in live if v not in files]
    return [
        f"yalls-backend files vs live list differ: {len(missing_live)} files not applied,"
        f" {len(missing_file)} live entries with no file"
    ]


def run_check() -> int:
    problems = check_files()
    print(json.dumps({"target": "yalls-backend", "files": len(file_versions()), "problems": problems}, indent=1))
    return 1 if problems else 0


def run_match() -> int:
    problems = check_files()
    files = file_versions()
    url = os.environ.get("YALLS_BACKEND_DB_URL_READONLY", "").strip()
    live: list[str] | None = None
    skipped = ""
    if url:
        try:
            live = live_versions(url)
        except (subprocess.CalledProcessError, OSError) as err:
            problems.append(f"live yalls-backend list cannot be read: {err}")
        else:
            problems.extend(match_lists(files, live))
    else:
        skipped = "YALLS_BACKEND_DB_URL_READONLY is not set; live list check skipped"
    print(json.dumps({
        "target": "yalls-backend",
        "project_ref": "wrzrymnfrtfskgvzbkwh",
        "files": len(files),
        "live_list": None if live is None else len(live),
        "skipped": skipped,
        "problems": problems,
    }, indent=1))
    return 1 if problems else 0


def main(argv: list[str]) -> int:
    if len(argv) != 2 or argv[1] not in ("check", "match"):
        print(__doc__)
        return 1
    try:
        return run_check() if argv[1] == "check" else run_match()
    except Failed as err:
        print(f"REFUSED: {err}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv))
