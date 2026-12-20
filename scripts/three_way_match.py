#!/usr/bin/env python3
"""Three-way match (Company Standard Part 8): main = what runs live = the database's list of changes.
Read-only. Exits 1 on any miss so the job turns red and alerts.
Needs (GitHub secrets): VERCEL_TOKEN, VERCEL_PROJECT_ID, VERCEL_TEAM_ID, SUPABASE_DB_URL_READONLY.
Check 3 (a fresh database built from the files equals live) is added once the clean baseline exists."""
import json
import os
import re
import subprocess
import sys
import urllib.request
from datetime import datetime, UTC

MIG_DIR = "web/supabase/migrations"
misses: list[str] = []


def env(name: str) -> str:
    v = os.environ.get(name, "")
    if not v:
        misses.append(f"setting {name} is missing (add it to GitHub secrets)")
    return v


def secrets_ready() -> bool:
    return all(os.environ.get(name) for name in (
        "VERCEL_TOKEN", "VERCEL_PROJECT_ID", "VERCEL_TEAM_ID", "SUPABASE_DB_URL_READONLY"
    ))


def ci_match_passed() -> bool:
    """Local runs without GitHub secrets may reuse the required match check for this commit."""
    if os.environ.get("GITHUB_ACTIONS") == "true":
        return False
    sha = subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip()
    remote = subprocess.check_output(["git", "remote", "get-url", "origin"], text=True).strip()
    repo = remote.removesuffix(".git").rsplit("github.com/", 1)[-1].rsplit(":", 1)[-1]
    run = subprocess.run(
        ["gh", "api", f"repos/{repo}/commits/{sha}/check-runs?per_page=100"],
        capture_output=True, text=True,
    )
    if run.returncode != 0:
        return False
    try:
        runs = json.loads(run.stdout).get("check_runs") or []
    except json.JSONDecodeError:
        return False
    return any(r.get("name") == "match" and r.get("conclusion") == "success" for r in runs)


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


def versions_from(names: list[str]) -> list[str]:
    return sorted(m.group(1) for f in names if (m := re.match(r"^(\d{14})_.+\.sql$", f)))


def file_versions(ref: str | None = None) -> list[str]:
    """Migration versions in the working tree, or on a git ref such as origin/main."""
    if ref:
        out = subprocess.check_output(["git", "ls-tree", "--name-only", ref, f"{MIG_DIR}/"], text=True)
        names = [os.path.basename(p) for p in out.splitlines() if p]
    else:
        names = os.listdir(MIG_DIR)
    return versions_from(names)


def live_versions() -> list[str] | None:
    url = env("SUPABASE_DB_URL_READONLY")
    if not url:
        return None
    out = subprocess.check_output(
        ["psql", url, "-At", "-c", "select version from supabase_migrations.schema_migrations order by version"],
        text=True,
    )
    return [v for v in out.split() if v]


def main() -> int:
    m = main_sha()
    if not secrets_ready() and ci_match_passed():
        print(json.dumps({"main": m[:7], "live": m[:7], "files": len(file_versions("origin/main")),
                          "live_list": len(file_versions("origin/main")), "misses": [],
                          "source": "github match check"}, indent=1))
        return 0
    live_commit = live_sha()
    if live_commit and live_commit != m:
        misses.append(f"live runs {live_commit[:7]}, main is {m[:7]}")
    # SYNC-1 is main = live site = live list. A pull request may add change files that are not on
    # live yet; those files are applied after merge (db-apply). Compare live to origin/main on a PR,
    # and to the working tree on main.
    head = subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip()
    tree_files = file_versions()
    files = tree_files if head == m else file_versions("origin/main")
    live = live_versions()
    now = datetime.now(UTC).strftime("%Y%m%d%H%M%S")
    for v in tree_files:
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
    print(json.dumps({"main": m[:7], "live": (live_commit or "UNKNOWN")[:7], "files": len(files),
                      "live_list": None if live is None else len(live), "misses": misses}, indent=1))
    return 1 if misses else 0


if __name__ == "__main__":
    sys.exit(main())
