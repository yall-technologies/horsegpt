#!/usr/bin/env python3
"""Has GitHub already passed every click test on exactly these files? Then the same tests need not run twice.
A push that only adds proof papers changes nothing a click test can see, yet it re-ran all of them. The answer is yes
only when every file outside .blueprint/proof/ is the same, byte for byte, the changed screens are the same, the green
run is under MAX_AGE old, it was web-ci itself in this repository, and it used the same test tools. The closing job
then fetches that run's own reports and click_parts.py checks them against today's full list, test by test.
Any doubt, any error and any re-run by hand means: run them all. main never reuses. A run that reused never counts as
a green run for the next one, so nothing is passed along past MAX_AGE.
Usage: click_reuse.py key  --size phone --screens '["/"]'      the name a really passed run leaves behind
       click_reuse.py find --size phone --screens '["/"]'      the number of the run to reuse, or nothing"""

import argparse
import hashlib
import json
import os
import sys
import urllib.error
import urllib.request
from collections.abc import Callable
from datetime import UTC, datetime, timedelta

from proof_check import git
from saas_screens import JOBS

PAPERS = ".blueprint/proof/"
TOOLS = (".github/workflows/web-ci.yml", "scripts/playbook")  # a run with other tools can't vouch for these
WORKFLOW = ".github/workflows/web-ci.yml"
MAX_AGE = timedelta(hours=24)
TIMEOUT_SEC = 20
Get = Callable[[str], dict]


def key(size: str, screens: str, listing: str) -> str:
    """One name for: this size, these changed screens, and every file but the proof papers."""
    kept = [row for row in listing.splitlines() if not row.split("\t", 1)[1].startswith(PAPERS)]
    if not kept:
        raise ValueError("git listed no files")
    whole = json.dumps([size, sorted(json.loads(screens)), kept])
    return f"clicks-pass-{size}-{hashlib.sha256(whole.encode()).hexdigest()}"


def why_not(found: dict, size: str, get: Get, same_tools: Callable[[str], bool], now: datetime) -> str | None:
    """Why this earlier run can't stand in, or None when it can. GitHub's own word is used, never the run's."""
    run = found.get("workflow_run") or {}
    if found.get("expired"):
        return "its reports are gone"
    if now - datetime.fromisoformat(found["created_at"]) > MAX_AGE:
        return "it is too old"
    if not run.get("repository_id") or run.get("head_repository_id") != run["repository_id"]:
        return "it came from a copy of this repository"
    facts = get(f"actions/runs/{run['id']}")
    if facts.get("path") != WORKFLOW:
        return "it was another workflow"
    if not same_tools(str(facts.get("head_sha"))):
        return "it used other test tools"
    jobs = get(f"actions/runs/{run['id']}/jobs?per_page=100").get("jobs") or []
    if [j.get("conclusion") for j in jobs if j.get("name") == JOBS[size]] != ["success"]:
        return "it did not end green"
    return None


def find(name: str, size: str, get: Get, same_tools: Callable[[str], bool], now: datetime) -> int | None:
    listed = get(f"actions/artifacts?per_page=100&name={name}").get("artifacts") or []
    for found in sorted((a for a in listed if a.get("name") == name), key=lambda a: a["created_at"], reverse=True):
        number = (found.get("workflow_run") or {}).get("id")
        why = why_not(found, size, get, same_tools, now)
        print(f"{size}: run {number} {'has passed all of this' if why is None else f'is no use: {why}'}",
              file=sys.stderr)
        if why is None:
            return int(number)
    return None


def ask(path: str) -> dict:
    req = urllib.request.Request(f"https://api.github.com/repos/{os.environ['GITHUB_REPOSITORY']}/{path}", headers={
        "Authorization": f"Bearer {os.environ['GITHUB_TOKEN']}", "User-Agent": "horsegpt-click-reuse"})
    with urllib.request.build_opener().open(req, timeout=TIMEOUT_SEC) as resp:
        return json.load(resp)


def same_tools_here(sha: str) -> bool:
    """Are the test tools at that commit the ones here? The commit is fetched from GitHub, not taken from the run."""
    if git("fetch", "--quiet", "--depth=1", "origin", sha).returncode:
        return False
    there, here = (git("rev-parse", *(f"{ref}:{t}" for t in TOOLS)) for ref in (sha, "HEAD"))
    return there.returncode == here.returncode == 0 and there.stdout == here.stdout


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("todo", choices=("key", "find"))
    ap.add_argument("--size", choices=tuple(JOBS), required=True)
    ap.add_argument("--screens", required=True)
    a = ap.parse_args()
    name = key(a.size, a.screens, git("ls-tree", "-r", "HEAD").stdout)
    if a.todo == "key":
        print(name)
        return 0
    if os.environ.get("GITHUB_EVENT_NAME") != "pull_request" or os.environ.get("GITHUB_RUN_ATTEMPT") != "1":
        print(f"{a.size}: main and a re-run by hand always run every test", file=sys.stderr)
        return 0
    try:
        number = find(name, a.size, ask, same_tools_here, datetime.now(UTC))
    except (OSError, urllib.error.URLError, KeyError, TypeError, ValueError) as err:
        print(f"{a.size}: could not tell ({err!r}), so every test runs", file=sys.stderr)
        return 0
    print(number or "")
    return 0


if __name__ == "__main__":
    sys.exit(main())
