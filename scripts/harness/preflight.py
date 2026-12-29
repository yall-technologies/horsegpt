#!/usr/bin/env python3
"""What to run before asking for a review: the faults outside reviewers keep finding, then the ten checks.
STOP   fix it first. Only checks that were right every time on real reviews may stop you, and the ten checks.
LOOK   a place to look, with file and line. It never stops you. Fine as it is? Say why, once, in the same database file:
         -- looked: <look> <name>: <why it is fine>
NOT RUN HERE   this computer lacks something, like the test database. GitHub runs it.
How often each was right is in .blueprint/speed/quick_checks.yaml. The ten checks are scripts/preflight.py's own.
Usage: python3 scripts/harness/preflight.py [--base origin/main] [--quick]   (--quick leaves out the ten checks)
Exit: 0 nothing to fix, 1 something to fix, 2 nothing to fix but some checks couldn't run here."""

import argparse
import importlib.util
import re
import subprocess
import sys
from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import repeat_faults

ROOT = Path(__file__).resolve().parents[2]
FILES = "web/supabase/migrations/"
TEN = "scripts/preflight.py"
SETTINGS = "scripts/policy_check.py"
MOST_SHOWN = 12
LACKING = re.compile(r"DATABASE_URL is required|ERR_MODULE_NOT_FOUND|not found on PATH|not installed")
FOUND_ANYWAY = re.compile(r"\b[1-9]\d* (?:file|problem)\(s\)")  # it counted something wrong before it had to give up


def git(*command: str) -> str:
    done = subprocess.run(["git", *command], cwd=ROOT, capture_output=True, text=True, errors="replace")
    if done.returncode:
        raise SystemExit(f"preflight: git {command[0]} failed: {done.stderr.strip()[-300:]}")
    return done.stdout


def contents(places: list[str]) -> Iterator[str]:
    """Many saved files in one go; asking git for each takes ten times as long."""
    out = subprocess.run(["git", "cat-file", "--batch"], cwd=ROOT, input="\n".join(places).encode(),
                         capture_output=True, check=True).stdout
    for _ in places:
        head, _, out = out.partition(b"\n")
        size = int(head.split()[-1])
        yield out[:size].decode(errors="replace")
        out = out[size + 1:]


def database_files(base: str) -> tuple[dict[str, str], dict[str, str]]:
    """The database files this branch adds or changes, saved or not, and the ones it started from."""
    start = git("merge-base", base, "HEAD").strip()
    names = git("diff", "--name-only", "-z", "--diff-filter=AM", start, "--", FILES).split("\0")
    names += git("ls-files", "-z", "--others", "--exclude-standard", "--", FILES).split("\0")
    new = {n: (ROOT / n).read_text(errors="replace") for n in sorted(set(names)) if n.endswith(".sql")}
    if not new:
        return {}, {}
    before = [n for n in git("ls-tree", "-r", "--name-only", start, "--", FILES).splitlines() if n.endswith(".sql")]
    return new, dict(zip(before, contents([f"{start}:{n}" for n in before]), strict=True))


def looks(base: str) -> tuple[list[str], int]:
    """The lines to show, and how many findings somebody already answered."""
    found = repeat_faults.found_in(*database_files(base))
    fresh = sorted((f for f in found if not f.answer), key=lambda f: (f.look, f.file, f.line))
    lines = [f"LOOK  {f.file}:{f.line}  {f.look} {f.name}: {f.why}" for f in fresh]
    more = len(lines) - MOST_SHOWN
    return lines[:MOST_SHOWN] + ([f"LOOK  and {more} more like these"] if more > 0 else []), len(found) - len(fresh)


def settings() -> list[str]:
    """A switch or setting that is in the database but not in the app's list, or the other way round."""
    done = subprocess.run([sys.executable, SETTINGS], cwd=ROOT, capture_output=True, text=True)
    if not done.returncode:
        return []
    return [f"STOP  settings: {line}" for line in (done.stdout.splitlines()[:-1] or done.stderr.splitlines()[-1:])]


def ten_checks(base: str) -> tuple[list[str], list[str]]:
    """What is red in scripts/preflight.py's own checks, and what couldn't run on this computer."""
    spec = importlib.util.spec_from_file_location("ten_checks", ROOT / TEN)
    ten = importlib.util.module_from_spec(spec)
    sys.modules["ten_checks"] = ten
    spec.loader.exec_module(ten)
    with ThreadPoolExecutor() as side_by_side:
        done = list(side_by_side.map(ten.run_check, ten.build_specs(base)))
    red, lacking = [], []
    for r in done:
        if r.status == "PASS":
            continue
        words = r.detail or r.summary
        if r.status == "SKIP" or (LACKING.search(f"{r.summary}\n{words}") and not FOUND_ANYWAY.search(words)):
            lacking.append(f"NOT RUN HERE  {r.name}: {' | '.join(words.splitlines()[:3])}")
        else:
            red.append(f"STOP  {r.name}: {words}")
    return red, lacking


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="origin/main")
    ap.add_argument("--quick", action="store_true")
    a = ap.parse_args()
    places, answered = looks(a.base)
    stops, lacking = settings(), []
    if not a.quick:
        red, lacking = ten_checks(a.base)
        stops += red
    print("\n".join([*stops, *places, *lacking]))
    print(f"preflight: {len(stops)} to fix, {len(places)} to look at, {answered} looked at before, "
          f"{len(lacking)} not run here{', ten checks left out' if a.quick else ''}")
    return 1 if stops else 2 if lacking else 0


if __name__ == "__main__":
    sys.exit(main())
