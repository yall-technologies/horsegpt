#!/usr/bin/env python3
"""Has GitHub already passed every click test on exactly these files? Then the same tests need not run twice.
A push that only adds proof papers changes nothing a click test can see, yet it re-ran all of them. An earlier run
stands in only when all of this holds, in GitHub's own words and never the run's:
  - every file outside .blueprint/proof/ is the same, byte for byte, in the merged tree the tests run on. The name that
    run left covers the tree it tested. The commit GitHub says it was for, merged into today's base here, must give
    this run's files too, so a run can't borrow another tree's name
  - the changed screens and the machine image are the same (the image is GitHub's and changes about once a week)
  - it was web-ci itself, for a pull request in this repository, it is completed, and all of it ended in success
  - it was for this same pull request, and every one its branch ever had goes into main and never went anywhere else.
    GitHub runs the web-ci.yml of the merge, so in a pull request into another branch the same commit could be passed
    by that branch's own web-ci.yml
  - it began under MAX_AGE ago and on the same day in every zone in DAYS, as many click tests work with dates
The closing job then checks that run's own reports against today's full list, test by test (click_parts.py). Just before
that it asks again whether the run may still stand in, as GitHub can start the closing job alone, days later.
Any doubt, any error and any re-run by hand means: run them all. main never reuses. A run that reused never counts as
a green run for the next one, so nothing is passed along past MAX_AGE.
A run of the same files that is still going is waited for, not stopped. A newer push with other files ends this one.
Usage: click_reuse.py key  --size phone --screens '["/"]' --machines /tmp/clicks   the name a passed run leaves behind
       click_reuse.py find --screens '["/"]'      phone=<run to reuse, or nothing>, and the same for laptop
       click_reuse.py still --size phone --run 7  ends in 1 when that run may no longer stand in"""

import argparse
import hashlib
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

from proof_check import git
from saas_proof import API, base_problem
from saas_screens import JOBS

PAPERS = ".blueprint/proof/"
WORKFLOW = ".github/workflows/web-ci.yml"
LINK = "120000"  # git's mark for a file that only points at another one
MAX_AGE = timedelta(hours=12)
DAYS = tuple(ZoneInfo(z) for z in ("UTC", "America/Chicago", "America/Denver"))  # every zone the click tests name
TIMEOUT_SEC = 20
PAUSE_SEC = 60  # GitHub allows 1,000 questions an hour for the whole repository
MAX_WAIT_SEC = 45 * 60
TRIES = 3
BEAT_SEC = 10  # between two tries of one question
UNSURE = (OSError, urllib.error.URLError, KeyError, TypeError, ValueError, StopIteration)
Get = Callable[[str], Any]  # GitHub answers with a record or a list


def steadily[T](look: Callable[[], T], sleep: Callable[[float], None] = time.sleep) -> T:
    """One failed call must not start every test or stop the run to wait for. TRIES misses in a row is an error."""
    for _ in range(TRIES - 1):
        try:
            return look()
        except UNSURE as err:
            say(f"GitHub did not answer ({err!r}); asking again")
            sleep(BEAT_SEC)
    return look()


def key(size: str, screens: str, listing: str, machines: list[str]) -> str:
    """One name for: this size, these changed screens, this machine image, and every file but the proof papers."""
    rows = [(row.split("\t", 1)[1], row) for row in listing.splitlines()]
    if WORKFLOW not in {name for name, _ in rows}:
        raise ValueError(f"git did not list {WORKFLOW}")
    if linked := [name for name, row in rows if row.startswith(LINK)]:
        raise ValueError(f"{linked[0]} points at another file, which could be a proof paper")
    if not machines or not all(machines):
        raise ValueError("the machine image is not known")
    kept = [row for name, row in rows if not name.startswith(PAPERS)]
    whole = json.dumps([size, sorted(json.loads(screens)), sorted(set(machines)), kept])
    return f"clicks-pass-{size}-{hashlib.sha256(whole.encode()).hexdigest()}"


def files(tree: str) -> str:
    got = git("ls-tree", "-r", tree)
    if got.returncode:
        raise ValueError(f"git can't list {tree}")
    return got.stdout


def fetch(sha: str) -> None:
    if git("fetch", "--quiet", "--no-tags", "origin", sha).returncode:
        raise OSError(f"GitHub does not hand out {sha}")


def merged(sha: str) -> str:
    """The files GitHub tests for this commit: the commit merged into today's base (HEAD is that merge for this run)."""
    if git("rev-parse", "--verify", "HEAD^2").returncode:
        raise ValueError("this is not a pull request's merge commit")
    steadily(lambda: fetch(sha))
    tree = git("merge-tree", "--write-tree", "HEAD^1", sha)
    if tree.returncode:
        raise ValueError(f"{sha} does not merge into the base")
    return files(tree.stdout.split()[0])


def why_old(began: str, now: datetime) -> str | None:
    start = datetime.fromisoformat(began)
    if not timedelta() <= now - start < MAX_AGE:
        return "it is too old"
    if any(start.astimezone(z).date() != now.astimezone(z).date() for z in DAYS):
        return "it began on another day"
    return None


def why_elsewhere(run: dict, get: Get) -> str | None:
    """Was this run for another pull request, or for a merge into another branch than main? GitHub tells what a run's
    pull request is now, not what it was then, so the gate's own question looks at all that happened to them."""
    mine = our_number()
    if run["head_branch"] != os.environ["GITHUB_HEAD_REF"] or [p["number"] for p in run["pull_requests"]] != [mine]:
        return "it was not for this pull request alone"
    if datetime.fromisoformat(run["created_at"]) < datetime.fromisoformat(get(f"pulls/{mine}")["created_at"]):
        return "it began before this pull request was opened"  # the branch's name may have been another's then
    return base_problem(run, lambda path: get(path.removeprefix(f"{API}/")))


def why_not(run: dict, size: str, get: Get, same: Callable[[str], bool], now: datetime) -> str | None:
    """Why this earlier run can't stand in, or None when it can."""
    ours = (run.get("repository") or {}).get("id")
    if not ours or (run.get("head_repository") or {}).get("id") != ours:
        return "it came from a copy of this repository"
    if (run.get("path"), run.get("event")) != (WORKFLOW, "pull_request"):
        return "it was not web-ci on a pull request"
    if (run.get("status"), run.get("conclusion")) != ("completed", "success"):
        return f"it is {run.get('status')} and ended as {run.get('conclusion')}"
    if why := why_old(run["created_at"], now):  # the first try's start: a second try keeps the parts that had passed
        return why
    jobs = get(f"actions/runs/{run['id']}/jobs?per_page=100").get("jobs") or []
    if [(j.get("status"), j.get("conclusion")) for j in jobs if j.get("name") == JOBS[size]] != [
            ("completed", "success")]:
        return "its closing check did not end green"
    if why := why_elsewhere(run, get):
        return why
    return None if same(str(run["head_sha"])) else "its files are not these files"


def find(name: str, size: str, get: Get, same: Callable[[str], bool], now: datetime) -> int | None:
    listed = get(f"actions/artifacts?per_page=100&name={name}").get("artifacts") or []
    numbers = {a["workflow_run"]["id"] for a in listed if a.get("name") == name and a.get("expired") is False}
    for number in sorted(numbers, reverse=True):
        why = why_not(get(f"actions/runs/{number}"), size, get, same, now)
        say(f"{size}: run {number} {'has passed all of this' if why is None else f'is no use: {why}'}")
        if why is None:
            return int(number)
    return None


class Superseded(Exception):
    """A newer push with other files is there. Testing this one would stop the newer one's tests."""


def going(get: Get, branch: str, mine: int, same: Callable[[str], bool]) -> int | None:
    """An older run of the same files that is still going and can still end green."""
    listed = get(f"actions/workflows/{Path(WORKFLOW).name}/runs?event=pull_request&per_page=50&branch="
                 + urllib.parse.quote(branch, safe=""))["workflow_runs"]
    me = next(r for r in listed if r["id"] == mine)
    for r in listed:
        if r["id"] == mine or r.get("head_repository") != me["head_repository"]:  # none when a copy was deleted
            continue
        newer = r["run_number"] > me["run_number"]
        if not newer and r["status"] == "completed":
            continue
        alike = r["head_sha"] == me["head_sha"] or same(r["head_sha"])
        if newer and not alike:
            raise Superseded(f"run {r['id']} is testing a newer push")
        if newer or not alike:
            continue
        jobs = get(f"actions/runs/{r['id']}/jobs?per_page=100")["jobs"]
        if all(j["conclusion"] in (None, "success", "skipped") for j in jobs):
            return int(r["id"])
    return None


def wait(look: Callable[[], int | None], sleep: Callable[[float], None] = time.sleep) -> None:
    """Until no older run of the same files is going. GitHub may miss a beat; TRIES misses in a row is an error."""
    missed, waited = 0, 0
    while True:
        try:
            number, missed = look(), 0
        except UNSURE:
            missed += 1
            if missed == TRIES:
                raise
            number = "?"
        if number is None:
            return
        if waited >= MAX_WAIT_SEC:
            return say(f"run {number} took too long")
        say(f"run {number} is testing these same files; waiting for it")
        sleep(PAUSE_SEC)
        waited += PAUSE_SEC


def say(words: str) -> None:
    print(words, file=sys.stderr, flush=True)


def ask(path: str) -> Any:
    req = urllib.request.Request(f"https://api.github.com/repos/{os.environ['GITHUB_REPOSITORY']}/{path}", headers={
        "Authorization": f"Bearer {os.environ['GITHUB_TOKEN']}", "User-Agent": "horsegpt-click-reuse"})
    with urllib.request.build_opener().open(req, timeout=TIMEOUT_SEC) as resp:
        return json.load(resp)


def machine() -> str:
    """The image of the machine this runs on, as GitHub names it. Empty when GitHub does not say."""
    parts = os.environ.get("ImageOS"), os.environ.get("ImageVersion")
    return "-".join(parts) if all(parts) else ""


def answers(screens: str) -> dict[str, int | None]:
    here = files("HEAD")
    names = {size: key(size, screens, here, [machine()]) for size in JOBS}
    known: dict[str, bool] = {}

    def same(sha: str) -> bool:
        """Do the tests see the same files for that commit as for this one?"""
        if sha not in known:
            try:
                known[sha] = key("any", screens, merged(sha), ["any"]) == key("any", screens, here, ["any"])
            except (OSError, ValueError) as err:
                say(str(err))
                known[sha] = False
        return known[sha]

    def look() -> dict[str, int | None]:
        return {size: find(name, size, ask, same, datetime.now(UTC)) for size, name in names.items()}

    branch, mine = os.environ["GITHUB_HEAD_REF"], int(os.environ["GITHUB_RUN_ID"])
    found = steadily(look)
    if all(found.values()):
        return found
    wait(lambda: going(ask, branch, mine, same))
    return steadily(look)


def our_number() -> int:
    """This run's pull request. GitHub writes refs/pull/<number>/merge."""
    refs, pull, number, merge = os.environ["GITHUB_REF"].split("/")
    if (refs, pull, merge) != ("refs", "pull", "merge"):
        raise ValueError("this is not a pull request's run")
    return int(number)


def by_hand() -> bool:
    return os.environ.get("GITHUB_RUN_ATTEMPT") != "1"


def why_no_longer(number: int, size: str) -> str | None:
    """The files were compared earlier in this same run. The clock, that run and this try can have moved on."""
    if by_hand():
        return "this is a re-run by hand, and its answer is from the first try"
    return steadily(lambda: why_not(ask(f"actions/runs/{number}"), size, ask, lambda _sha: True, datetime.now(UTC)))


def main() -> int:
    ap = argparse.ArgumentParser()
    todo = ap.add_subparsers(dest="todo", required=True)
    one, two, three = todo.add_parser("key"), todo.add_parser("find"), todo.add_parser("still")
    for p in (one, three):
        p.add_argument("--size", choices=tuple(JOBS), required=True)
    three.add_argument("--run", type=int, required=True)
    one.add_argument("--machines", type=Path, required=True)
    for p in (one, two):
        p.add_argument("--screens", required=True)
    a = ap.parse_args()
    if a.todo == "key":
        parts = sorted(a.machines.glob("*.json"))  # each part leaves its report and, beside it, its machine's image
        machines = [m.read_text().strip() if (m := p.with_suffix(".machine")).exists() else "" for p in parts]
        print(key(a.size, a.screens, files("HEAD"), machines))
        return 0
    if a.todo == "still":
        try:
            why = why_no_longer(a.run, a.size)
        except UNSURE as err:
            why = f"could not tell ({err!r})"
        if why:
            say(f"::error::Run {a.run} can't stand in any more: {why}. 'Re-run all jobs' runs every click test")
        return 1 if why else 0
    found: dict[str, int | None] = {}
    if os.environ.get("GITHUB_EVENT_NAME") != "pull_request" or by_hand():
        say("main and a re-run by hand always run every test")
    else:
        try:
            found = answers(a.screens)
        except Superseded as err:
            say(f"{err}, so this one stops here")
            return 1
        except UNSURE as err:
            say(f"could not tell ({err!r}), so every test runs")
    for size in JOBS:
        print(f"{size}={found.get(size) or ''}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
