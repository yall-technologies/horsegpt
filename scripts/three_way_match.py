#!/usr/bin/env python3
"""Three-way match (Company Standard Part 8): main = what runs live = the database's list of changes.
Read-only. Exits 1 on any miss so the job turns red and alerts.
Needs (GitHub secrets): VERCEL_TOKEN, VERCEL_PROJECT_ID, VERCEL_TEAM_ID, SUPABASE_DB_URL_READONLY,
BACKEND_DB_URL_READONLY (yalls-backend: its change files must match its list of changes by name).
Check 3 (a fresh database built from the files equals live) is added once the clean baseline exists."""
import json
import os
import re
import subprocess
import sys
import urllib.request
from datetime import datetime, UTC

MIG_DIR = "web/supabase/migrations"
BACKEND_DIRS = ("web/supabase/yalls-backend", "web/supabase/registry")
BACKEND_SINCE = "20261219"  # yalls-backend change files are kept in git from this day on
BACKEND_LIST = "select name from supabase_migrations.schema_migrations where version >= '20261219' order by name"
misses: list[str] = []


def env(name: str) -> str:
    v = os.environ.get(name, "")
    if not v:
        misses.append(f"setting {name} is missing (add it to GitHub secrets)")
    return v


def main_sha() -> str:
    return subprocess.check_output(["git", "rev-parse", "origin/main"], text=True).strip()


def live_sha() -> str | None:
    token, project, team = env("VERCEL_TOKEN"), env("VERCEL_PROJECT_ID"), env("VERCEL_TEAM_ID")
    if not (token and project and team):
        return None
    url = (
        f"https://api.vercel.com/v6/deployments?projectId={project}&teamId={team}"
        "&target=production&state=READY&limit=1"
    )
    if not url.startswith("https://api.vercel.com/"):  # fixed https host only
        raise ValueError("unexpected Vercel URL")
    req = urllib.request.Request(url, headers={"Authorization": f"Bearer {token}"})
    https_only = urllib.request.build_opener(urllib.request.HTTPSHandler)  # no file: or other schemes
    with https_only.open(req, timeout=30) as resp:
        dep = json.load(resp)["deployments"][0]
    meta = dep.get("meta", {})
    if meta.get("githubCommitRef") != "main":
        misses.append(f"live build {dep['uid']} came from '{meta.get('githubCommitRef') or 'a hand deploy'}', not main")
    return meta.get("githubCommitSha")


def file_versions() -> list[str]:
    return sorted(m.group(1) for f in os.listdir(MIG_DIR) if (m := re.match(r"^(\d{14})_.+\.sql$", f)))


def live_versions() -> list[str] | None:
    url = env("SUPABASE_DB_URL_READONLY")
    if not url:
        return None
    out = subprocess.check_output(
        ["psql", url, "-At", "-c", "select version from supabase_migrations.schema_migrations order by version"],
        text=True,
    )
    return [v for v in out.split() if v]


def backend_check() -> None:
    """yalls-backend: every change file in git (not UNDO_) is on the live list by name, and back."""
    files = sorted(
        f[:-4]
        for d in BACKEND_DIRS
        if os.path.isdir(d)
        for f in os.listdir(d)
        if f.endswith(".sql") and not f.startswith("UNDO_") and f[:8] >= BACKEND_SINCE
    )
    url = env("BACKEND_DB_URL_READONLY")  # a missing secret is already a miss (env() records it), so the check fails
    if not url:
        return
    live = [v for v in subprocess.check_output(["psql", url, "-At", "-c", BACKEND_LIST], text=True).split() if v]
    not_applied = [f for f in files if f not in live]
    no_file = [v for v in live if v not in files]
    if not_applied or no_file:
        misses.append(
            f"yalls-backend: {len(not_applied)} change files not on its live list {not_applied[:5]},"
            f" {len(no_file)} live entries with no file on this branch {no_file[:5]}"
        )


def main() -> int:
    m = main_sha()
    live_commit = live_sha()
    if live_commit and live_commit != m:
        misses.append(f"live runs {live_commit[:7]}, main is {m[:7]}")
    files, live = file_versions(), live_versions()
    now = datetime.now(UTC).strftime("%Y%m%d%H%M%S")
    for v in files:
        if v > now:
            misses.append(f"change file {v} is dated in the future")
    if live is not None:
        if files != live:
            missing_live = [v for v in files if v not in live]
            missing_file = [v for v in live if v not in files]
            misses.append(
                f"files vs live list differ: {len(missing_live)} files not applied,"
                f" {len(missing_file)} live entries with no file"
            )
    backend_check()
    print(json.dumps({"main": m[:7], "live": (live_commit or "UNKNOWN")[:7], "files": len(files),
                      "live_list": None if live is None else len(live), "misses": misses}, indent=1))
    return 1 if misses else 0


if __name__ == "__main__":
    sys.exit(main())
