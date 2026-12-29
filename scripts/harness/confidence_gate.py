#!/usr/bin/env python3
"""Scores every finished pull request from 0 to 100 and says what the score lets it do. The rules and points are in
.blueprint/speed/auto_approve.yaml, and the owner's own numbers are repeated here as a floor.
  90 or more: goes live by itself. 80 to 89: up to 4 on one card, for one yes. Under 80: alone, with its own yes.
A pull request that isn't finished gets no score. Finished means: an outside review said VERIFIED for exactly this code,
in its own record and in Handoffs; every answer is in the record; GitHub's checks are green; no .md file.
A change to this script, what it uses or its settings never gets a score.
  python3 scripts/harness/confidence_gate.py --history handoffs.json               shows the list. Changes nothing.
  python3 scripts/harness/confidence_gate.py --history handoffs.json --card        also prints the cards to ask with
  python3 scripts/harness/confidence_gate.py --history handoffs.json --go-live --branch <your branch>    does it
--history is the Handoffs tab saved as json, either the rows or {"values": rows}. Without it nothing reaches 90."""

import argparse
import json
import re
import sys
import time
from dataclasses import replace
from pathlib import Path

import yaml

from pieces import Piece, git, share

ROOT = Path(__file__).resolve().parents[2]
SETTINGS = ROOT / ".blueprint" / "speed" / "auto_approve.yaml"
ITSELF = ("scripts/harness/confidence_gate.py", "scripts/harness/confidence_gate_test.py", "scripts/harness/pieces.py",
          "scripts/harness/batch_merge.py", "scripts/harness/batch_merge_test.py", "scripts/harness/hub.py",
          "scripts/harness/batch_checks.py",
          "scripts/playbook/**", ".blueprint/playbooks/**", ".blueprint/speed/auto_approve.yaml",
          ".github/workflows/**")  # GitHub's own checks hold this up, so they count as part of it
FULL, FLOOR_LIVE, FLOOR_CARD, MOST = 100, 90, 80, 4
FLOOR_POINTS = {"risky": 40, "machinery": 30, "big": 25, "failed_reviews": 20}
FLOOR_LINES, FLOOR_FILES, FLOOR_FAILED = 400, 12, 1
FLOOR_PATHS = {"risky": ("web/supabase/migrations/**", "web/proxy.ts", "web/src/core/access/**", "**/*auth*/**",
                         "**/*billing*/**", "**/*payment*", "**/.env*"),
               "machinery": (".github/**", "scripts/**", "AGENTS.yaml")}
LIVE, CARD, ALONE, NOT_YET = "live by itself", "one card", "alone", "not finished"
COMMIT = re.compile(r"\b[0-9a-f]{40}\b")
NO = re.compile(r"\s*(?:NOT VERIFIED\b(?! YET)|FAILED\b)")
YES = re.compile(r"\s*VERIFIED\b")
VERDICT_CELLS = slice(1, 4)  # the status stands in the second, third or fourth column
SEC_PER_MIN = 60


def matches(path: str, pattern: str) -> bool:
    """* stays inside one folder, ** crosses folders, and big letters don't matter."""
    rx = re.escape(pattern).replace(r"\*\*/", "(?:.*/)?").replace(r"\*\*", ".*").replace(r"\*", "[^/]*")
    return re.fullmatch(rx, path, re.I) is not None


def hit(files, patterns) -> str | None:
    return next((f for f in sorted(files) if any(matches(f, p) for p in patterns)), None)


def settings(file: Path = SETTINGS) -> dict:
    rules = yaml.safe_load(file.read_text())
    off = rules["points_off"]
    looser = [name for name, least in FLOOR_POINTS.items() if off[name]["points"] < least]
    looser += [f"{name} paths" for name, must in FLOOR_PATHS.items() if not set(must) <= set(off[name]["paths"])]
    for name, bad in (("live_by_itself_at", rules["live_by_itself_at"] < FLOOR_LIVE),
                      ("one_card_at", rules["one_card_at"] < FLOOR_CARD),
                      ("most_together", not 1 <= rules["most_together"] <= MOST),
                      ("over_lines", off["big"]["over_lines"] > FLOOR_LINES),
                      ("over_files", off["big"]["over_files"] > FLOOR_FILES),
                      ("more_than", off["failed_reviews"]["more_than"] > FLOOR_FAILED)):
        looser += [name] if bad else []
    if looser:
        raise SystemExit(f"confidence gate: the settings are looser than the owner's rules: {', '.join(looser)}")
    return rules


def score(p: Piece, rules: dict) -> tuple[int | None, list[str]]:
    """The points, and a plain reason for each one lost. None means it may not be scored."""
    if own := hit(p.files, ITSELF):
        return None, [f"changes the scoring or the checks it stands on ({own})"]
    off, lost, why = rules["points_off"], 0, []

    def take(name: str, reason: str) -> None:
        nonlocal lost
        lost += off[name]["points"]
        why.append(f"-{off[name]['points']} {reason}")

    if risky := hit(p.files, off["risky"]["paths"]):
        take("risky", f"touches {risky}")
    elif p.words:
        take("risky", f"has lines about {', '.join(p.words)}")
    if machine := hit(p.files, off["machinery"]["paths"]):
        take("machinery", f"touches {machine}")
    if p.lines > off["big"]["over_lines"] or len(p.files) > off["big"]["over_files"]:
        take("big", f"is big: {p.lines} lines in {len(p.files)} files")
    if p.failed is None:
        take("failed_reviews", "nobody could tell how many reviews it failed")
    elif p.failed > off["failed_reviews"]["more_than"]:
        take("failed_reviews", f"failed {p.failed} reviews")
    return max(FULL - lost, 0), why


def route(p: Piece, rules: dict) -> tuple[str, int | None, list[str]]:
    """Which of the groups it falls in, its points and why."""
    if p.waits_for or not p.files:
        return NOT_YET, None, [*p.waits_for] or ["it changes nothing"]
    points, why = score(p, rules)
    if points is None:
        return ALONE, None, why
    if outside := hit(p.files, rules["goes_alone"]):
        return ALONE, points, [*why, f"brings in outside code ({outside})"]
    if points >= rules["live_by_itself_at"]:
        return LIVE, points, why
    return (CARD if points >= rules["one_card_at"] else ALONE), points, why


def batches(pieces: list[Piece], most: int, split: frozenset[str] = frozenset()) -> list[list[Piece]]:
    """Groups that share no file, first come first served. A commit in split was in a failed batch: it goes alone."""
    out: list[list[Piece]] = []
    for p in pieces:
        for group in out:
            if (len(group) < most and p.commit not in split and group[0].commit not in split
                    and not any(share(p.files, q.files) for q in group)):
                group.append(p)
                break
        else:
            out.append([p])
    return out


def rows_of(file: Path) -> list[list[str]]:
    data = json.loads(file.read_text())
    return [[str(c) for c in r] for r in (data["values"] if isinstance(data, dict) else data) if r]


def verdicts(rows: list[list[str]]) -> list[tuple[bool, str, str]]:
    """Each review in Handoffs: did it pass, the first commit after the verdict's word, and the row's whole text."""
    out = []
    for r in rows:
        for cell in r[VERDICT_CELLS]:
            if NO.match(cell) or YES.match(cell):
                named = COMMIT.search(cell)
                out.append((bool(YES.match(cell)), named[0] if named else "", "\n".join(r)))
                break
    return out


def failed_reviews(said: list[tuple[bool, str, str]], number: int, commits: set[str]) -> int:
    """Failed reviews of this pull request, or of any commit in it: work moves to a new number when a thread ends."""
    mine = re.compile(rf"(?:PR|pull request|pull/|#)\s*#?{number}\b", re.I)
    return sum(1 for ok, commit, text in said if not ok and (commit in commits or mine.search(text)))


def with_history(p: Piece, rows: list[list[str]] | None, base: str, reviewed: str | None, where: Path) -> Piece:
    """Adds what Handoffs says. reviewed is the commit its own record calls VERIFIED."""
    if rows is None:
        return p
    said = verdicts(rows)
    commits = set(git(where, "rev-list", f"{base}..{p.commit}").split())
    ok = any(good and commit == reviewed for good, commit, _ in said) if reviewed else False
    waits = () if ok else ("no VERIFIED row in Handoffs names the commit its record says was reviewed",)
    return replace(p, failed=failed_reviews(said, p.number, commits), waits_for=(*p.waits_for, *waits))


def fresh_rows(file: Path | None, minutes: int) -> list[list[str]] | None:
    if file is None:
        return None
    if time.time() - file.stat().st_mtime > minutes * SEC_PER_MIN:
        raise SystemExit(f"confidence gate: {file} is older than {minutes} minutes. Save the Handoffs tab again.")
    return rows_of(file)


def card(group: list[Piece], rules: dict) -> str:
    """The text for one card, so one yes can cover the group."""
    lines = [f"Put {'this' if len(group) == 1 else f'these {len(group)}'} live on horsegpt.com?"]
    for p in group:
        _, points, why = route(p, rules)
        lines.append(f"- {p.title} (#{p.number}, {points} of {FULL}). {'; '.join(why) or 'nothing against it'}.")
        lines.append(f"  Commit {p.commit}. {len(p.files)} files, {p.lines} lines.")
    lines += ["They share no file and are tested together once. If that test fails, each is tested by itself.",
              "To undo: take back the one join, or only one of them."]
    return "\n".join(lines)


def shown(pieces: list[Piece], rules: dict, split: frozenset[str], cards: bool) -> str:
    routed = {p.number: route(p, rules) for p in pieces}
    out = []
    for name in (LIVE, CARD, ALONE, NOT_YET):
        mine = [p for p in pieces if routed[p.number][0] == name]
        out.append(f"{name.upper()}: {len(mine)}")
        groups = batches(mine, rules["most_together"], split) if name in (LIVE, CARD) else [[p] for p in mine]
        for group in groups:
            if len(group) > 1:
                out.append(f"  together: {', '.join(f'#{p.number}' for p in group)}")
            for p in group:
                _, points, why = routed[p.number]
                more = f" (and {len(why) - 1} more)" if len(why) > 1 and name == NOT_YET else ""
                told = why[:1] if name == NOT_YET else why
                out.append(f"  #{p.number} {'no score' if points is None else points}: {p.title}. "
                           f"{'; '.join(told) or 'nothing against it'}{more}")
            if cards and name == CARD:
                out += ["  ---- card ----", card(group, rules), "  --------------"]
    return "\n".join(out)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--history", type=Path)
    ap.add_argument("--card", action="store_true")
    ap.add_argument("--go-live", action="store_true")
    ap.add_argument("--branch", default="", help="the one branch you may push; only with --go-live")
    a = ap.parse_args()
    if a.go_live and (not a.branch or a.history is None):
        ap.error("--go-live needs --branch and --history")
    import batch_merge  # it needs the scoring above
    import hub
    rules = settings()
    rows = fresh_rows(a.history, rules["history_max_age_minutes"])
    site = hub.Hub(ROOT)
    if a.go_live:
        return batch_merge.go_live(site, rules, rows, a.branch)
    pieces = site.pieces(rules, rows)
    print(shown(pieces, rules, site.split_before(), a.card))
    print("Automatic go-live is " + (site.why_off(rules) or "ON") + ". Nothing was approved, joined or merged.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
