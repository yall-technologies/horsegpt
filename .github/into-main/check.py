#!/usr/bin/env python3
"""Only the collecting branch goes into main. Main's copy of this file judges; nothing from the pull request is run.

A pull request passes when it comes from this repository and one of these holds:
  1. its branch is the collecting branch named in main's collecting.yaml
  2. it hands over to itself: its collecting.yaml names it and records the change, and the old branch has nothing open
  3. it carries an emergency file for its own number, with the owner's yes
Too many open pull requests is only a warning.
Limit: the records are typed by whoever opens the pull request, so the reviewer still opens the approval message.
Usage: python3 .github/into-main/check.py   (reads REPO, NUMBER, HEAD_REPO, HEAD, HEAD_SHA and GH_TOKEN)"""

import json
import os
import re
import subprocess
import sys
from collections.abc import Callable
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]
PLACE = ".github/into-main"
NAMES = f"{PLACE}/collecting.yaml"
MESSAGE = re.compile(r"cmsg_[0-9A-Za-z]{20,}")
MAX_BYTES = 20_000
MIN_WORDS = 4
Show = Callable[[str], str | None]


def load(text: str | None) -> dict:
    """The file as a dictionary; anything missing, too big or not readable counts as empty."""
    if text is None or len(text) > MAX_BYTES:
        return {}
    try:
        got = yaml.safe_load(text)
    except yaml.YAMLError:
        return {}
    return got if isinstance(got, dict) else {}


def real_words(text: object) -> bool:
    return isinstance(text, str) and len({w.lower() for w in re.findall(r"[^\W\d_]{2,}", text)}) >= MIN_WORDS


def approved(record: dict) -> str | None:
    if not MESSAGE.fullmatch(str(record.get("approval", ""))):
        return "approval must be the id of the message that holds the yes (cmsg_...)"
    return None if real_words(record.get("why")) else "why must say the reason in real words"


def handover_problem(main: dict, mine: dict, branch: str, open_heads: Callable[[], list[str]]) -> str | None:
    """Why this pull request's own collecting.yaml does not hand over to `branch`; None when it does."""
    old, before, after = main.get("collecting_branch"), main.get("handovers"), mine.get("handovers")
    if mine.get("collecting_branch") != branch:
        return "its collecting.yaml does not name it"
    if not isinstance(before, list) or not isinstance(after, list) or after[:-1] != before:
        return "handovers must keep every earlier line and add exactly one at the end"
    line = after[-1]
    if not isinstance(line, dict) or line.get("from") != old or line.get("to") != branch:
        return f"the new handovers line must go from {old} to {branch}"
    if why := approved(line):
        return f"handovers: {why}"
    if old in open_heads():
        return f"{old} still has an open pull request into main; merge or close it first"
    return None


def emergency_problem(record: dict, number: int, branch: str) -> str | None:
    if record.get("pull_request") != number or record.get("branch") != branch:
        return f"it must name pull request {number} and branch {branch}"
    if not str(record.get("owner_words") or "").strip():
        return "owner_words must hold what the owner said"
    return approved(record)


def judge(main: dict, number: int, branch: str, same_repo: bool, theirs: Show,
          open_heads: Callable[[], list[str]]) -> tuple[bool, str]:
    collecting = main.get("collecting_branch")
    if not collecting or not isinstance(collecting, str):
        return False, f"main's {NAMES} names no collecting branch"
    if not same_repo:
        return False, "it comes from another copy of the repository"
    mine = load(theirs(NAMES))
    if branch == collecting:
        if theirs(NAMES) is None:
            return False, f"it has no {NAMES}; join the newest main into it first"
        if mine.get("collecting_branch") == collecting and mine.get("handovers") == main.get("handovers"):
            return True, f"{branch} is the collecting branch"
        return False, f"the collecting branch must leave the names in {NAMES} alone; a new branch hands over to itself"
    path = f"{PLACE}/emergency/{number}.yaml"
    if (text := theirs(path)) is not None:
        if why := emergency_problem(load(text), number, branch):
            return False, f"{path}: {why}"
        return True, f"EMERGENCY, {load(text)['approval']}: {load(text)['why']}"
    if mine.get("collecting_branch") in (collecting, None):
        return False, f"{branch} is not the collecting branch; join its work into {collecting}"
    if why := handover_problem(main, mine, branch, open_heads):
        return False, f"handover: {why}"
    return True, f"handover from {collecting} to {branch}"


def pile_warning(count: int, limit: object) -> str | None:
    if not isinstance(limit, int) or count <= limit:
        return None
    return f"{count} pull requests are open, more than {limit}. Close the ones a newer one replaced."


def open_pulls(repo: str) -> list[dict]:
    out = subprocess.run(["gh", "api", "--paginate", f"repos/{repo}/pulls?state=open&per_page=100", "--jq",
                          ".[] | {repo: .head.repo.full_name, head: .head.ref, base: .base.ref}"],
                         check=True, capture_output=True, text=True).stdout
    return [json.loads(line) for line in out.splitlines()]


def show_at(sha: str) -> Show:
    def show(path: str) -> str | None:
        got = subprocess.run(["git", "show", f"{sha}:{path}"], cwd=ROOT, capture_output=True, text=True,
                             errors="replace")
        return got.stdout if got.returncode == 0 else None
    return show


def main() -> int:
    env = os.environ
    repo, sha, branch = env["REPO"], env["HEAD_SHA"], env["HEAD"]
    if not re.fullmatch(r"[0-9a-f]{40}", sha):
        print("::error::HEAD_SHA is not a commit")
        return 1
    subprocess.run(["git", "cat-file", "-e", f"{sha}^{{commit}}"], cwd=ROOT, check=True)  # not fetched: stop here
    names = load((ROOT / NAMES).read_text())

    def heads() -> list[str]:
        return [p["head"] for p in open_pulls(repo) if p["base"] == "main" and p["repo"] == repo]

    ok, why = judge(names, int(env["NUMBER"]), branch, env["HEAD_REPO"] == repo, show_at(sha), heads)
    try:
        if told := pile_warning(len(open_pulls(repo)), names.get("warn_above_open_pull_requests")):
            print(f"::warning title=Too many open pull requests::{told}")
    except (subprocess.CalledProcessError, OSError, ValueError):
        print("::notice::could not count the open pull requests; this does not change the answer")
    print(f"::{'notice' if ok else 'error'} title=Into main::{'YES' if ok else 'NO'}: {why}")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
