#!/usr/bin/env python3
"""Only the collecting branch goes into main. Main's copy of this file judges; nothing from the pull request is run.

A pull request passes when it comes from this repository and one of these holds:
  1. it carries an emergency file for its own number, with the owner's yes. Read first, so nothing else can stop it
  2. its own collecting.yaml names its branch, with a reason, and no other open pull request into main names itself
Too many open pull requests is only a warning.
Limit: this stops accidents, not someone determined. Names, reasons and message ids are typed by whoever opens the
pull request and nothing here can tell a made-up id from a real one, so the reviewer opens the approval message.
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
# Not in .github/: the gate refuses a .github/ file beside app work. This folder is one the locked playbooks cover.
PLACE = ".blueprint/research/into-main"
NAMES = f"{PLACE}/collecting.yaml"
MESSAGE = re.compile(r"cmsg_[0-9A-Za-z]{20,}")
MAX_BYTES = 20_000
MIN_WORDS = 4
Show = Callable[[str], str | None]
Rivals = Callable[[], list[int]]


def load(text: str | None) -> dict:
    """The file as a dictionary; anything missing, too big or not readable counts as empty."""
    if text is None or len(text) > MAX_BYTES:
        return {}
    try:
        got = yaml.safe_load(text)
    except (yaml.YAMLError, ValueError, RecursionError):
        return {}
    return got if isinstance(got, dict) else {}


def real_words(text: object) -> bool:
    return isinstance(text, str) and len({w.lower() for w in re.findall(r"[^\W\d_]{2,}", text)}) >= MIN_WORDS


def approved(record: dict) -> str | None:
    if not MESSAGE.fullmatch(str(record.get("approval", ""))):
        return "approval must be the id of the message that holds the yes (cmsg_...)"
    return None if real_words(record.get("why")) else "why must say the reason in real words"


def collecting(names: dict) -> tuple[object, object]:
    """The branch a collecting.yaml names, and why."""
    line = names.get("collecting")
    return (line.get("branch"), line.get("why")) if isinstance(line, dict) else (None, None)


def emergency_problem(record: dict, number: int, branch: str) -> str | None:
    if record.get("pull_request") != number or record.get("branch") != branch:
        return f"it must name pull request {number} and branch {branch}"
    if not str(record.get("owner_words") or "").strip():
        return "owner_words must hold what the owner said"
    return approved(record)


def judge(main: dict, number: int, branch: str, same_repo: bool, theirs: Show, rivals: Rivals) -> tuple[bool, str]:
    if not same_repo:
        return False, "it comes from another copy of the repository"
    path = f"{PLACE}/emergency/{number}.yaml"
    if (text := theirs(path)) is not None:
        if why := emergency_problem(load(text), number, branch):
            return False, f"{path}: {why}"
        return True, f"EMERGENCY, {load(text)['approval']}: {load(text)['why']}"
    named, reason = collecting(load(theirs(NAMES)))
    if not named or not isinstance(named, str):
        return False, f"its {NAMES} is missing or can't be read; join the newest main, or put the reason in quotes"
    if named != branch:
        return False, f"{branch} is not the collecting branch; join its work into {named}"
    if not real_words(reason):
        return False, f"{NAMES}: why must say the reason in real words"
    before, old_reason = collecting(main)
    if before != branch and reason == old_reason:
        return False, f"{NAMES}: why is still the reason for {before}; say why it changed hands"
    if others := rivals():
        return False, f"pull request {', '.join(map(str, others))} also names itself the collecting branch; close one"
    return True, f"{branch} is the collecting branch" + ("" if before == branch else f", handed over from {before}")


def pile_warning(count: int, limit: object) -> str | None:
    if not isinstance(limit, int) or count <= limit:
        return None
    return f"{count} pull requests are open, more than {limit}. Close the ones a newer one replaced."


def open_pulls(repo: str) -> list[dict]:
    out = subprocess.run(["gh", "api", "--paginate", f"repos/{repo}/pulls?state=open&per_page=100", "--jq", ".[] | "
                          "{number, repo: .head.repo.full_name, head: .head.ref, sha: .head.sha, base: .base.ref}"],
                         check=True, capture_output=True, text=True).stdout
    return [json.loads(line) for line in out.splitlines()]


def rivals_of(repo: str, number: int) -> list[int]:
    """Other open pull requests into main that name themselves. Anything that can't be read stops the check."""
    others = [p for p in open_pulls(repo) if p["base"] == "main" and p["repo"] == repo and p["number"] != number]
    if others:
        subprocess.run(["git", "fetch", "-q", "--no-tags", "--depth=1", "origin", *{p["sha"] for p in others}],
                       cwd=ROOT, check=True)
    return [p["number"] for p in others if collecting(load(show_at(p["sha"])(NAMES)))[0] == p["head"]]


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
    held = ROOT / NAMES
    names = load(held.read_text(errors="replace") if held.is_file() else None)
    number = int(env["NUMBER"])
    ok, why = judge(names, number, branch, env["HEAD_REPO"] == repo, show_at(sha), lambda: rivals_of(repo, number))
    try:
        if told := pile_warning(len(open_pulls(repo)), names.get("warn_above_open_pull_requests")):
            print(f"::warning title=Too many open pull requests::{told}")
    except (subprocess.CalledProcessError, OSError, ValueError):
        print("::notice::could not count the open pull requests; this does not change the answer")
    print(f"::{'notice' if ok else 'error'} title=Into main::{'YES' if ok else 'NO'}: {why}")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
