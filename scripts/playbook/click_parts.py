#!/usr/bin/env python3
"""Splits the click tests of one size (phone or laptop) into parts that run side by side, and says afterwards whether
every test ran. One machine per size went past the 45 minute limit. Used by .github/workflows/web-ci.yml.
A test file always stays whole, since the tests in one file may build on each other. Each part has its own database and
app: two parts on one database would trip over each other. To add a part, add its number in both lists in web-ci.yml.
Usage: click_parts.py pick --part 2 --of 3 all.json      the files of one part, one pattern a line for playwright
       click_parts.py check --result success all.json reports/      red unless each test in all.json ran in one part
all.json is playwright's own list (--list --reporter=json); reports/ holds the json report of each part."""

import argparse
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

PICTURES = "screens/changed.spec.ts"
PICTURE_SEC, TEST_SEC = 2, 5  # one test of each kind, measured 2026-12-27; only used to make the parts about even
RAN = ("expected", "flaky")  # flaky: green on its second try, which also passed when one machine ran them all
MS_PER_MIN = 60_000
NEAR_LIMIT_MIN = 35  # a part is stopped at 45
SHOWN = 20


def tests(report: dict) -> list[dict]:
    """Every test in a playwright json report: its id, file, title and how it went."""
    out = []

    def walk(suite: dict, above: str) -> None:
        for spec in suite.get("specs") or []:
            out.extend({"id": spec["id"], "file": spec["file"], "went": t["status"],
                        "name": f"{spec['file']} › {above}{spec['title']}"} for t in spec["tests"])
        for inner in suite.get("suites") or []:
            walk(inner, f"{above}{inner['title']} › ")

    for suite in report.get("suites") or []:
        walk(suite, "")
    return out


def split(listed: list[dict], of: int) -> list[list[str]]:
    """The files of each part: the longest file first, always to the part with the least to do."""
    cost = Counter()
    for t in listed:
        cost[t["file"]] += PICTURE_SEC if t["file"] == PICTURES else TEST_SEC
    parts, load = [[] for _ in range(of)], [0] * of
    for file in sorted(cost, key=lambda f: (-cost[f], f)):
        least = load.index(min(load))
        parts[least].append(file)
        load[least] += cost[file]
    return [sorted(p) for p in parts]


def pick(listed: list[dict], part: int, of: int) -> list[str]:
    if not 1 <= part <= of:
        sys.exit(f"click tests: there is no part {part} of {of}")
    files = split(listed, of)[part - 1]
    if not files:  # playwright runs everything when it is given no files
        sys.exit(f"click tests: part {part} of {of} has nothing to run; use fewer parts")
    return [f"/tests/e2e/{re.escape(f)}$" for f in files]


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
            print(f"::warning::{name} took {took:.0f} minutes and is stopped at 45. Add a part in web-ci.yml.")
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
    one = todo.add_parser("pick")
    one.add_argument("--part", type=int, required=True)
    one.add_argument("--of", type=int, required=True)
    whole = todo.add_parser("check")
    whole.add_argument("--result", required=True)
    for p in (one, whole):
        p.add_argument("all", type=Path)
    whole.add_argument("reports", type=Path)
    a = ap.parse_args()
    listed = tests(json.loads(a.all.read_text()))
    if a.todo == "check":
        return check(a.result, listed, a.reports)
    print("\n".join(pick(listed, a.part, a.of)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
