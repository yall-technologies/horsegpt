"""GitHub's side of a batch: a pull request that only joins finished pull requests (scripts/harness/batch_merge.py).
Such a branch adds one paper, .blueprint/proof/batch/<branch-slug>.json, that names each piece, its commit, and either
the owner's message id or the score that approved it. It passes only when all of this holds, worked out again here:
  every piece passes the same check of its answers and its outside review as it would alone;
  the branch is exactly main plus those pieces, with not one line more or less;
  the pieces share no file, and the score is worked out from the code, not read from the paper.
It does nothing until scripts/playbook/saas_checks.py and proof_check.py ask it, which needs its own pull request.
A paper can't show who typed it: every session uses one account."""

import json
import re
from pathlib import Path

from confidence_gate import CARD, LIVE, NOT_YET, route, settings, too_big
from pieces import (Piece, Trouble, changed_lines, differs, papers_missing, says, share, slug, together, touched,
                    words_in)
from plain import cant_tell

FOLDER = ".blueprint/proof/batch/"
SCORE, OWNER = "the score", "the owner"
MESSAGE = re.compile(r"cmsg_[A-Za-z0-9]{20,}")
SHA = re.compile(r"[0-9a-f]{40}")


def name_of(branch: str) -> str:
    return f"{FOLDER}{slug(branch)}.json"


def paper(branch: str, base: str, where: Path) -> dict | None:
    """The batch paper this branch adds, or None for every ordinary pull request."""
    file = where / name_of(branch)
    if not file.is_file() or says(where, "cat-file", "-e", f"{base}:{name_of(branch)}"):
        return None
    try:
        data = json.loads(file.read_text())
    except ValueError:
        data = None
    return data if isinstance(data, dict) else {}


def approval_problem(said: dict, p: Piece, alone: bool, rules: dict) -> str | None:
    group, points, why = route(p, rules)
    if group == NOT_YET:
        return "; ".join(why)
    if said.get("approved_by") == SCORE:
        return None if group == LIVE else f"it may not go live by its score ({points}: {'; '.join(why)})"
    if said.get("approved_by") != OWNER or not MESSAGE.fullmatch(str(said.get("ref") or "")):
        return "it needs the id of the owner's message, or a score"
    return None if alone or group in (LIVE, CARD) else f"it must go live alone ({'; '.join(why)})"


def problems(data: dict, branch: str, base: str, where: Path, head: str = "HEAD", judge=papers_missing,
             rules: dict | None = None) -> list[str]:
    rules = rules or settings()
    said = data.get("pieces")
    if not isinstance(said, list) or not 1 <= len(said) <= rules["most_together"]:
        return [f"batch: the paper must name 1 to {rules['most_together']} pull requests"]
    if any(not isinstance(s, dict) or not isinstance(s.get("number"), int) or not s.get("branch")
           or not SHA.fullmatch(str(s.get("commit") or "")) for s in said):
        return ["batch: every piece needs its number, branch and full commit id"]
    out, seen = [], []
    for s in said:
        who, commit = f"batch: #{s['number']}", s["commit"]
        try:
            if not says(where, "merge-base", "--is-ancestor", commit, head):
                out.append(f"{who}: its commit is not in this branch")
                continue
            files, lines = touched(where, base, commit)
            if any(f.startswith(FOLDER) for f in differs(where, base, commit)):
                out.append(f"{who}: is a batch itself")
            count, unsure = s.get("failed_reviews"), cant_tell(where, base, commit)
            p = Piece(s["number"], "", s["branch"], commit, files, lines,
                      words_in(where, base, commit, rules["points_off"]["risky"]["words"]),
                      count if isinstance(count, int) and count >= 0 else None,
                      letters=len(changed_lines(where, base, commit)),
                      needs_person=(f"a script can't tell what it changes for members ({unsure})",) if unsure else ())
            if bad := approval_problem(s, p, len(said) == 1, rules):
                out.append(f"{who}: {bad}")
            out += [f"{who} and #{q.number} both change {f}" for q in seen if (f := share(files, q.files))]
            out += [f"{who}: {x}" for x in judge(where, base, commit, s["branch"])]
            seen.append(p)
        except Trouble as err:
            out.append(f"{who}: {err}")
    if any(s.get("approved_by") == SCORE for s in said) and too_big(seen, rules):
        out.append("batch: it is too big as a whole to go live by the score")
    try:
        extra = differs(where, together(where, base, [(s["number"], s["commit"]) for s in said]), head)
        out += [f"batch: {f} is not what main and the pieces give" for f in sorted(extra - {name_of(branch)})]
    except Trouble as err:
        out.append(f"batch: {err}")
    return out


def report(data: dict, branch: str, base: str, where: Path) -> int:
    found = problems(data, branch, base, where)
    for f in found:
        print(f)
    for s in data.get("pieces") or [] if not found else []:
        by = f"score {s.get('score')}" if s["approved_by"] == SCORE else f"message {s['ref']}"
        print(f"batch: #{s['number']} at {s['commit']}, approved by {s['approved_by']} ({by})")
    print(f"BATCH: {len(data.get('pieces') or [])} pull requests, {len(found)} problems")
    return 1 if found else 0
