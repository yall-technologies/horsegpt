#!/usr/bin/env python3
"""Splits the click tests of one size (phone or laptop) into parts that run side by side, and says afterwards whether
every test ran. Used by .github/workflows/web-ci.yml, which stops a part at 4 minutes: a stopped part is red.
A test file always stays whole, since the tests in one file may build on each other; only the pictures of changed
screens, which stand alone, are dealt out one by one. Each part has its own database and app: two parts on one database
would trip over each other. To add parts, change the size's number and list in web-ci.yml.
Usage: click_parts.py plan --of 18 --size phone all.json plan/    plan/N.files and plan/N.screens for every part N
       click_parts.py check --result success all.json reports/      red unless each test in all.json ran in one part
all.json is playwright's own list (--list --reporter=json); reports/ holds the json report of each part."""

import argparse
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

from common import load_yaml

PICTURES = "screens/changed.spec.ts"
PICTURE_TITLE = "picture of "
PICTURE_SEC, TEST_SEC = 2, 4  # one picture, and one test of a file with no measured time; measured 2026-12-29
FIRST = 1.5
TIMES = Path(__file__).with_name("click_times.yaml")
RAN = ("expected", "flaky")  # flaky: green on its second try, which also passed when one machine ran them all
MS_PER_MIN = 60_000
NEAR_LIMIT_MIN = 2.75  # a part is stopped at 4, and setting up takes under one
SHOWN = 20


def tests(report: dict) -> list[dict]:
    """Every test in a playwright json report: its id, file, title and how it went."""
    out = []

    def walk(suite: dict, above: str) -> None:
        for spec in suite.get("specs") or []:
            out.extend({"id": spec["id"], "file": spec["file"], "title": spec["title"], "went": t["status"],
                        "name": f"{spec['file']} › {above}{spec['title']}"} for t in spec["tests"])
        for inner in suite.get("suites") or []:
            walk(inner, f"{above}{inner['title']} › ")

    for suite in report.get("suites") or []:
        walk(suite, "")
    return out


def split(listed: list[dict], of: int, times: dict[str, float]) -> list[list[tuple[str, str]]]:
    """The work of each part, as (file, screen): the longest first, always to the part with the least to do. The first
    one counts half as much again, which with a quick set-up leaves time to run a file of a minute again."""
    counts = Counter((t["file"], t["title"] if t["file"] == PICTURES else "") for t in listed)
    cost = {w: PICTURE_SEC if w[1] else times.get(w[0], n * TEST_SEC) for w, n in counts.items()}
    parts, load = [[] for _ in range(of)], [0.0] * of
    for work in sorted(cost, key=lambda w: (-cost[w], w)):
        least = load.index(min(load))
        parts[least].append(work)
        load[least] += cost[work] * (1 if load[least] else FIRST)
    return [sorted(p) for p in parts]


def plan(listed: list[dict], of: int, times: dict[str, float]) -> list[tuple[list[str], list[str]]]:
    """For each part: one pattern a file for playwright, and the changed screens it takes pictures of."""
    out = []
    for part, work in enumerate(split(listed, of, times), 1):
        if not work:  # playwright runs everything when it is given no files
            sys.exit(f"click tests: part {part} of {of} has nothing to run; use fewer parts")
        files = sorted({f for f, _ in work})
        out.append(([f"/tests/e2e/{re.escape(f)}$" for f in files],
                    [title.removeprefix(PICTURE_TITLE) for _, title in work if title]))
    return out


def problems(result: str, listed: list[dict], reports: dict[str, list[dict]]) -> list[str]:
    """Why these click tests don't count. The result is GitHub's own word on the parts: success only if all passed."""
    out = [] if result == "success" else [f"GitHub says the parts ended as '{result or 'unknown'}', not success"]
    if not listed:
        out.append("the full list of tests is empty")
    ran, known = defaultdict(list), {t["id"] for t in listed}
    for part, done in reports.items():
        for t in done:
            ran[t["id"]].append(part)
            if t["went"] not in RAN:
                out.append(f"{'did not run' if t['went'] == 'skipped' else 'failed'} in {part}: {t['name']}")
            if t["id"] not in known:
                out.append(f"ran in {part} but is not in the full list: {t['name']}")
    for t in listed:
        if len(ran[t["id"]]) != 1:
            out.append(f"ran in {', '.join(ran[t['id']])}: {t['name']}" if ran[t["id"]]
                       else f"ran in no part: {t['name']}")
    return out


def check(result: str, listed: list[dict], folder: Path) -> int:
    raw = {p.stem: json.loads(p.read_text()) for p in sorted(folder.glob("*.json"))}
    reports = {name: tests(report) for name, report in raw.items()}
    for name, report in raw.items():
        took = report["stats"]["duration"] / MS_PER_MIN
        print(f"{name}: {len(reports[name])} tests, {took:.1f} minutes")
        if took > NEAR_LIMIT_MIN:
            print(f"::warning::{name} took {took:.1f} minutes and is stopped at 4. Add parts in web-ci.yml.")
    went = Counter(t["went"] for done in reports.values() for t in done)
    for name, done in reports.items():
        for t in (t for t in done if t["went"] == "flaky"):
            print(f"passed on its second try, in {name}: {t['name']}")
    found = problems(result, listed, reports)
    for line in found[:SHOWN]:
        print(line)
    if len(found) > SHOWN:
        print(f"and {len(found) - SHOWN} more")
    print(f"{len(listed)} tests in the full list: {went['expected']} passed, {went['flaky']} passed on a second try, "
          f"{len(found)} problems")
    return 1 if found else 0


def main() -> int:
    ap = argparse.ArgumentParser()
    todo = ap.add_subparsers(dest="todo", required=True)
    deal = todo.add_parser("plan")
    deal.add_argument("--of", type=int, required=True)
    deal.add_argument("--size", required=True)
    whole = todo.add_parser("check")
    whole.add_argument("--result", required=True)
    for p in (deal, whole):
        p.add_argument("all", type=Path)
        p.add_argument("folder", type=Path)
    a = ap.parse_args()
    listed = tests(json.loads(a.all.read_text()))
    if a.todo == "check":
        return check(a.result, listed, a.folder)
    a.folder.mkdir(parents=True, exist_ok=True)
    for part, (files, screens) in enumerate(plan(listed, a.of, load_yaml(TIMES)[a.size]), 1):
        (a.folder / f"{part}.files").write_text("\n".join(files) + "\n")
        (a.folder / f"{part}.screens").write_text(json.dumps(screens))
    return 0


if __name__ == "__main__":
    sys.exit(main())
