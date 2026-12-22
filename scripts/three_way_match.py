#!/usr/bin/env python3
"""Three-way match (Company Standard Part 8): main = what runs live = the database's list of changes.
Read-only. Exits 1 on any miss so the job turns red and alerts.
Needs (GitHub secrets): VERCEL_TOKEN, VERCEL_PROJECT_ID, VERCEL_TEAM_ID, SUPABASE_DB_URL_READONLY.
When those are absent, fall back to GitHub deployments and DATABASE_URL so a local gate can still
prove main, live, and the change-file list. Check 3 (a fresh database built from the files equals
live) is added once the clean baseline exists."""
import json
import os
import re
import subprocess
import sys
import urllib.request
from datetime import datetime, UTC

MIG_DIR = "web/supabase/migrations"
HTTP_TIMEOUT_SEC = 30
SHA_SHORT = 7
DEPLOY_PAGE = 10
misses: list[str] = []


def env(name: str) -> str:
    return os.environ.get(name, "")


def miss_setting(name: str) -> None:
    misses.append(f"setting {name} is missing (add it to GitHub secrets)")


def main_sha() -> str:
    subprocess.run(["git", "fetch", "origin", "main"], check=False, capture_output=True, text=True)
    return subprocess.check_output(["git", "rev-parse", "origin/main"], text=True).strip()


def live_sha_vercel() -> str | None:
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
    with https_only.open(req, timeout=HTTP_TIMEOUT_SEC) as resp:
        dep = json.load(resp)["deployments"][0]
    meta = dep.get("meta", {})
    if meta.get("githubCommitRef") != "main":
        misses.append(f"live build {dep['uid']} came from '{meta.get('githubCommitRef') or 'a hand deploy'}', not main")
    return meta.get("githubCommitSha")


def origin_repo() -> str:
    raw = subprocess.check_output(["git", "remote", "get-url", "origin"], text=True).strip()
    raw = raw.removesuffix(".git")
    if raw.startswith("git@github.com:"):
        return raw.split(":", 1)[1]
    if "github.com/" in raw:
        return raw.split("github.com/", 1)[1]
    raise ValueError("origin is not a GitHub repository")


def live_sha_github() -> str | None:
    token = env("GITHUB_TOKEN") or env("YALL_GITHUB_TOKEN")
    if not token:
        miss_setting("VERCEL_TOKEN")
        miss_setting("VERCEL_PROJECT_ID")
        miss_setting("VERCEL_TEAM_ID")
        return None
    url = f"https://api.github.com/repos/{origin_repo()}/deployments?per_page={DEPLOY_PAGE}"
    if not url.startswith("https://api.github.com/"):  # fixed https host only
        raise ValueError("unexpected GitHub URL")
    req = urllib.request.Request(
        url,
        headers={
            "Authorization": f"Bearer {token}",
            "Accept": "application/vnd.github+json",
            "User-Agent": "horsegpt-three-way-match",
        },
    )
    https_only = urllib.request.build_opener(urllib.request.HTTPSHandler)  # no file: or other schemes
    with https_only.open(req, timeout=HTTP_TIMEOUT_SEC) as resp:
        rows = json.load(resp)
    if not isinstance(rows, list) or not rows:
        misses.append("live GitHub deployment list is empty")
        return None
    chosen = next((d for d in rows if d.get("ref") == "main" and d.get("sha")), rows[0])
    if chosen.get("ref") != "main":
        misses.append(f"live build came from '{chosen.get('ref') or 'a hand deploy'}', not main")
    return chosen.get("sha")


def live_sha() -> str | None:
    sha = live_sha_vercel()
    if sha:
        return sha
    return live_sha_github()


def file_versions() -> list[str]:
    return sorted(m.group(1) for f in os.listdir(MIG_DIR) if (m := re.match(r"^(\d{14})_.+\.sql$", f)))


def live_versions() -> list[str] | None:
    url = env("SUPABASE_DB_URL_READONLY") or env("DATABASE_URL")
    if not url:
        miss_setting("SUPABASE_DB_URL_READONLY")
        return None
    try:
        out = subprocess.check_output(
            ["psql", url, "-At", "-c", "select version from supabase_migrations.schema_migrations order by version"],
            text=True,
            stderr=subprocess.STDOUT,
        )
    except subprocess.CalledProcessError:
        misses.append("live migration list could not be read")
        return None
    return [v for v in out.split() if v]


def main() -> int:
    m = main_sha()
    live_commit = live_sha()
    if live_commit and live_commit != m:
        misses.append(f"live runs {live_commit[:SHA_SHORT]}, main is {m[:SHA_SHORT]}")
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
    print(json.dumps({"main": m[:SHA_SHORT], "live": (live_commit or "UNKNOWN")[:SHA_SHORT], "files": len(files),
                      "live_list": None if live is None else len(live), "misses": misses}, indent=1))
    return 1 if misses else 0


if __name__ == "__main__":
    sys.exit(main())
