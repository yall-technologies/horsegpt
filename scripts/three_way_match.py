#!/usr/bin/env python3
"""Three-way match (Company Standard Part 8): main = what runs live = the database's list of changes.
A change that ran must also be the very file, with the very undo, that sits here (db_guard_seal.py).
Read-only. Exits 1 on any miss so the job turns red and alerts.
Needs (GitHub secrets): VERCEL_TOKEN, VERCEL_PROJECT_ID, VERCEL_TEAM_ID, SUPABASE_DB_URL_READONLY.
When those are absent, fall back to GitHub deployments and DATABASE_URL so a local gate can still
prove main, live, and the change-file list. On push to main, polls Vercel for up to
THREE_WAY_WAIT_SECONDS (default 0 on PRs for instant checks) so a fresh deploy can finish."""
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, UTC
from pathlib import Path

from db_guard_seal import frozen, unsealed

MIG_DIR = "web/supabase/migrations"
UNDO_DIR = "web/supabase/undo"
HTTP_TIMEOUT_SEC = 30
SHA_SHORT = 7
DEPLOY_PAGE = 10
DEFAULT_WAIT_SEC = 0
DEFAULT_POLL_INTERVAL_SEC = 15
misses: list[str] = []


def env(name: str) -> str:
    return os.environ.get(name, "")


def env_int(name: str, default: int) -> int:
    raw = env(name).strip()
    if not raw:
        return default
    try:
        return max(0, int(raw))
    except ValueError:
        return default


def miss_setting(name: str, target: list[str] | None = None) -> None:
    buf = misses if target is None else target
    buf.append(f"setting {name} is missing (add it to GitHub secrets)")


def main_sha() -> str:
    subprocess.run(["git", "fetch", "origin", "main"], check=False, capture_output=True, text=True)
    return subprocess.check_output(["git", "rev-parse", "origin/main"], text=True).strip()


def live_sha_vercel(notes: list[str]) -> str | None:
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
        deployments = json.load(resp).get("deployments") or []
    if not deployments:
        notes.append("live Vercel production deployment list is empty")
        return None
    dep = deployments[0]
    meta = dep.get("meta", {})
    if meta.get("githubCommitRef") != "main":
        notes.append(f"live build {dep['uid']} came from '{meta.get('githubCommitRef') or 'a hand deploy'}', not main")
    return meta.get("githubCommitSha")


def origin_repo() -> str:
    raw = subprocess.check_output(["git", "remote", "get-url", "origin"], text=True).strip()
    raw = raw.removesuffix(".git")
    if raw.startswith("git@github.com:"):
        return raw.split(":", 1)[1]
    if "github.com/" in raw:
        return raw.split("github.com/", 1)[1]
    raise ValueError("origin is not a GitHub repository")


def live_sha_github(notes: list[str]) -> str | None:
    token = env("GITHUB_TOKEN") or env("YALL_GITHUB_TOKEN")
    if not token:
        miss_setting("VERCEL_TOKEN", notes)
        miss_setting("VERCEL_PROJECT_ID", notes)
        miss_setting("VERCEL_TEAM_ID", notes)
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
        notes.append("live GitHub deployment list is empty")
        return None
    chosen = next((d for d in rows if d.get("ref") == "main" and d.get("sha")), rows[0])
    if chosen.get("ref") != "main":
        notes.append(f"live build came from '{chosen.get('ref') or 'a hand deploy'}', not main")
    return chosen.get("sha")


def live_sha_once() -> tuple[str | None, list[str]]:
    notes: list[str] = []
    sha = live_sha_vercel(notes)
    if sha:
        return sha, notes
    return live_sha_github(notes), notes


def live_sha(target_sha: str) -> str | None:
    wait_sec = env_int("THREE_WAY_WAIT_SECONDS", DEFAULT_WAIT_SEC)
    poll_sec = max(1, env_int("THREE_WAY_POLL_INTERVAL_SECONDS", DEFAULT_POLL_INTERVAL_SEC))
    deadline = time.monotonic() + wait_sec
    last_sha: str | None = None
    last_notes: list[str] = []
    while True:
        try:
            last_sha, last_notes = live_sha_once()
        except (urllib.error.URLError, TimeoutError) as err:
            last_sha, last_notes = None, [f"live deployment lookup failed: {err}"]
        if last_sha == target_sha or wait_sec <= 0:
            break
        if last_sha is None and any("is missing" in n for n in last_notes):
            break
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            break
        shown = (last_sha or "UNKNOWN")[:SHA_SHORT]
        print(
            f"three-way-match: live {shown} != main {target_sha[:SHA_SHORT]}; "
            f"waiting {min(poll_sec, int(remaining))}s ({int(remaining)}s left)",
            flush=True,
        )
        time.sleep(min(poll_sec, remaining))
    misses.extend(last_notes)
    return last_sha


def change_files() -> dict[str, Path]:
    return {m.group(1): Path(MIG_DIR, f) for f in sorted(os.listdir(MIG_DIR))
            if (m := re.match(r"^(\d{14})_.+\.sql$", f))}


def live_entries() -> dict[str, str] | None:
    """Each version on live's list, with the seal recorded beside it."""
    url = env("SUPABASE_DB_URL_READONLY") or env("DATABASE_URL")
    if not url:
        miss_setting("SUPABASE_DB_URL_READONLY")
        return None
    try:
        out = subprocess.check_output(
            ["psql", url, "-At", "-F", " ", "-c",
             "select version, case when statements[1] like 'change %' then replace(array_to_string(statements, ','),"
             " chr(10), ' ') end from supabase_migrations.schema_migrations order by version"],
            text=True,
            stderr=subprocess.STDOUT,
        )
    except subprocess.CalledProcessError:
        misses.append("live migration list could not be read")
        return None
    return dict(line.split(" ", 1) for line in out.splitlines() if line)


def main() -> int:
    m = main_sha()
    live_commit = live_sha(m)
    if live_commit and live_commit != m:
        misses.append(f"live runs {live_commit[:SHA_SHORT]}, main is {m[:SHA_SHORT]}")
    on_disk, entries = change_files(), live_entries()
    files, live = list(on_disk), None if entries is None else list(entries)
    misses.extend(frozen("origin/main", MIG_DIR, UNDO_DIR))
    if entries is not None:
        misses.extend(unsealed(on_disk, entries, Path(UNDO_DIR)))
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
