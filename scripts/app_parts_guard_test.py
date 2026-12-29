#!/usr/bin/env python3
"""Tries the app parts guard on made-up database files, so a rewrite that drops an app can't slip past it."""

import re
import sys
import tempfile
from pathlib import Path

from app_parts_guard import MIGRATIONS, problems

HERE = Path(__file__).resolve().parent

PIECES = re.split(r"^== (\w+)\n", (HERE / "fixtures" / "app_parts_guard.sql").read_text(), flags=re.M)
SQL = dict(zip(PIECES[1::2], PIECES[2::2], strict=True))
RACING = "race_picks (horsegpt.racing_my_data: race_picks, race_points)"

# What it is, the files after the list (each a few pieces), how many problems, words they hold, words they don't.
CASES = [
    ("nothing after it", [], 0, [], []),
    ("an app that adds its own part", ["barn_part"], 0, [], []),
    ("a rewrite without Race picks", ["download_head end"], 1, ["my_data_export", f"Lost: {RACING}."], ["shared ("]),
    ("a rewrite that keeps them", ["download_head with_race_picks end"], 1, ["Nothing is lost today"], ["Lost:"]),
    ("a rewrite after another app joined", ["barn_part", "download_head with_race_picks end"], 1,
     ["Lost: barn (horsegpt.barn_my_data: barn_jobs)"], ["race_picks"]),
    ("Race picks only in a comment", ["download_head race_picks_in_a_comment end"], 1, [f"Lost: {RACING}"], []),
    ("a merge list one line short", ["short_lines"], 1,
     ["horse_merge_lines", "Lost: shared (horsegpt.shared_horse_lines: animal_photos)"], []),
    ("a new version that still reads the list", ["reads_the_list"], 0, [], []),
    ("dropping a shared function", ["drops"], 1, ["drops or renames horsegpt.horse_merge_busy"], []),
    ("renaming a shared function", ["renames"], 1, ["drops or renames horsegpt.my_data_export"], []),
    ("changing only its rights", ["rights_only"], 0, [], []),
    ("quoted names in capitals", ["quoted_capitals"], 1, ["Lost: shared", RACING], []),
]


def run(name: str, later: list[str], many: int, has: list[str], hasnt: list[str]) -> str | None:
    with tempfile.TemporaryDirectory() as folder:
        files = []
        for i, pieces in enumerate(["download_head end racing", "list reads_the_list", *later]):
            files.append(Path(folder) / f"2026122700000{i}_sample.sql")
            files[-1].write_text("".join(SQL[p] for p in pieces.split()))
        got = problems(files)
    said = " ".join(got)
    if len(got) != many:
        return f"{name}: {len(got)} problems, not {many}: {said}"
    wrong = [w for w in has if w not in said] + [w for w in hasnt if w in said]
    return f"{name}: wrong words {wrong} in: {said}" if wrong else None


def main() -> int:
    failed = [f for f in (run(*case) for case in CASES) if f]
    if not problems([]):
        failed.append("with no list at all it has to say nothing was checked")
    real = problems(sorted(MIGRATIONS.glob("*.sql")))
    if real:
        failed.append(f"this checkout: {real}")
    print(f"app parts guard test: {len(CASES) + 2 - len(failed)} passed, {len(failed)} failed")
    for item in failed:
        print("FAIL", item)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
