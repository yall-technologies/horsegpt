#!/usr/bin/env python3
"""Joins finished pull requests that share no file, has GitHub test them once together, and puts them live.
  python3 scripts/harness/batch_merge.py try --pulls 12 13 --test "npm --prefix web run test:unit"
      Tests the join on this machine. When it is red, tests each alone and then in pairs, and names the bad one.
  python3 scripts/harness/batch_merge.py join --pulls 12 13 --yes cmsg_... --branch <yours> --history handoffs.json
      Opens the one pull request that joins them, with the owner's own yes: the id of the message or tap that said it.
Going live by the score is confidence_gate.py --go-live. Each time it runs it takes one step: it looks at the batch that
is waiting, or opens the next one. Before a merge everything is read again: the switch, each commit, each review, each
check. Red means the pieces go one by one after that. It never writes a score down as the owner's yes, and it never
merges on one: a script can't see who said yes, so a batch joined with --yes is merged by the go-live thread."""

import argparse
import json
import subprocess
import sys
import tempfile
from collections.abc import Callable
from itertools import combinations
from pathlib import Path

import batch_checks as bc
import confidence_gate as cg
from hub import BAD, OK, RED, STOPPED, TITLE, Hub
from pieces import Piece, Trouble, add_file, git, says, share, together
from telling import by_score, paper_of, tell, tell_what_was_missed

TEST_MINUTES, SEC_PER_MIN, TITLE_MOST = 60, 60, 200


def isolate(pieces: list, green: Callable[[list], bool]) -> dict:
    """Finds what is wrong with a red batch. clean is what still passes together without the bad ones."""
    if green(pieces):
        return {"green": True, "bad": [], "pairs": [], "clean": pieces}
    if len(pieces) == 1:
        return {"green": False, "bad": pieces, "pairs": [], "clean": []}
    bad = [p for p in pieces if not green([p])]
    rest = [p for p in pieces if p not in bad]
    if bad and (len(rest) < 2 or green(rest)):
        return {"green": False, "bad": bad, "pairs": [], "clean": rest}
    pairs = [pair for pair in combinations(rest, 2) if (len(rest) == 2) or not green(list(pair))]
    in_pair = {id(p) for pair in pairs for p in pair}
    return {"green": False, "bad": bad, "pairs": pairs, "clean": [p for p in rest if pairs and id(p) not in in_pair]}


def tested_here(site: Hub, test: str) -> Callable[[list[Piece]], bool]:
    def green(pieces: list[Piece]) -> bool:
        tip = together(site.root, site.base, [(p.number, p.commit) for p in pieces])
        with tempfile.TemporaryDirectory(prefix="batch-") as held:
            copy = Path(held) / "copy"
            git(site.root, "worktree", "add", "--quiet", "--detach", str(copy), tip)
            try:
                if (site.root / "web/node_modules").is_dir():
                    (copy / "web").mkdir(exist_ok=True)
                    (copy / "web/node_modules").symlink_to(site.root / "web/node_modules")
                code = subprocess.run(["bash", "-c", test], cwd=copy, stdin=subprocess.DEVNULL,
                                      timeout=TEST_MINUTES * SEC_PER_MIN).returncode
            except subprocess.TimeoutExpired:
                code = 1
            finally:
                git(site.root, "worktree", "remove", "--force", str(copy))
        print(f"{' + '.join(f'#{p.number}' for p in pieces)}: {'green' if code == 0 else 'red'}", flush=True)
        return code == 0
    return green


def entry(p: Piece, rules: dict, yes: str | None) -> dict:
    _, points, why = cg.route(p, rules)
    by = {"approved_by": bc.OWNER, "ref": yes} if yes else {"approved_by": bc.SCORE, "rule": rules["decided_in"]}
    return {"number": p.number, "title": p.title, "branch": p.branch, "commit": p.commit, "score": points,
            "reasons": why, "failed_reviews": p.failed, **by}


def open_batch(site: Hub, rules: dict, group: list[Piece], branch: str, yes: str | None = None) -> int:
    """Pushes the join to the one branch given and opens its pull request. Returns its number."""
    for p in group:
        kind, _, why = cg.route(p, rules)
        if kind == cg.NOT_YET or (not yes and kind != cg.LIVE) or (len(group) > 1 and kind == cg.ALONE):
            raise Trouble(f"#{p.number} can't be in this batch ({kind}): {'; '.join(why)}")
    if len(group) > rules["most_together"]:
        raise Trouble(f"a batch holds at most {rules['most_together']}")
    if clash := next((f"#{a.number} and #{b.number} both change {f}" for a, b in combinations(group, 2)
                      if (f := share(a.files, b.files))), None):
        raise Trouble(clash)
    data = {"pieces": [entry(p, rules, yes) for p in group]}
    tip = together(site.root, site.base, [(p.number, p.commit) for p in group])
    tip = add_file(site.root, tip, bc.name_of(branch), json.dumps(data, indent=1) + "\n",
                   "Batch paper: what is joined here and what approved it")
    if wrong := bc.problems(data, branch, site.base, site.root, tip, site.judge, rules):
        raise Trouble("the join is not right: " + "; ".join(wrong))
    push(site, tip, branch)
    title = (TITLE + "; ".join(p.title for p in group))[:TITLE_MOST]
    pull = site.ask("POST", f"{site.repo}/pulls", {"title": title, "head": branch, "base": "main",
                                                   "body": body(data["pieces"])})
    return pull["number"]


def push(site: Hub, tip: str, branch: str) -> None:
    """Only a new branch, one whose work is all on main, or one that held an earlier batch is written over."""
    if branch in ("main", "master") or not says(site.root, "check-ref-format", f"refs/heads/{branch}"):
        raise Trouble("a batch needs a branch of its own")
    there = git(site.root, "ls-remote", "origin", f"refs/heads/{branch}").split()
    old = there[0] if there else ""
    if old:
        site.refresh(old)
        if not (says(site.root, "merge-base", "--is-ancestor", old, site.base)
                or says(site.root, "cat-file", "-e", f"{old}:{bc.name_of(branch)}")):
            raise Trouble(f"{branch} holds other work, so it is left alone")
    git(site.root, "push", "--quiet", f"--force-with-lease=refs/heads/{branch}:{old}", "origin",
        f"{tip}:refs/heads/{branch}")


def body(said: list[dict]) -> str:
    lines = ["Joins finished pull requests that share no file, so they are tested once together.", ""]
    for s in said:
        by = "the owner's yes" if s["approved_by"] == bc.OWNER else f"the score, {s['score']} of {cg.FULL}"
        lines.append(f"- #{s['number']} {s['title']}: approved by {by}. {'; '.join(s['reasons']) or 'No points off'}.")
    lines += ["", *(f"Piece: #{s['number']} {s['commit']}" for s in said)]
    return "\n".join(lines) + "\n\n🤖 Generated with [Claude Code](https://claude.com/claude-code)"


def ours(pull: dict) -> bool:
    return (pull["head"]["repo"] or {}).get("id") == pull["base"]["repo"]["id"]


def not_ready(site: Hub, rules: dict, rows: list | None, pull: dict) -> tuple[str, list[str]]:
    """Everything, read again for one waiting batch. OK only when nothing at all is wrong."""
    head, branch = pull["head"]["sha"], pull["head"]["ref"]
    site.refresh(head)
    if not says(site.root, "merge-base", "--is-ancestor", site.base, head):
        return "old", ["main has moved since the join"]
    try:
        data = json.loads(git(site.root, "show", f"{head}:{bc.name_of(branch)}"))
        wrong = bc.problems(data, branch, site.base, site.root, head, lambda *a: site.judge(*a, True), rules)
        for s in data["pieces"] if not wrong else []:
            now = site.piece(site.get(f"pulls/{s['number']}"), rules, rows, known=s["commit"])
            kind, points, why = cg.route(now, rules)
            if kind == cg.NOT_YET or (s["approved_by"] == bc.SCORE and kind != cg.LIVE):
                wrong.append(f"#{s['number']} may not go live now ({points}): {'; '.join(why)}")
    except (ValueError, KeyError, TypeError) as err:
        wrong = [f"its paper can't be read ({err})"]
    if wrong:
        return "old", wrong
    return site.state(head, yes_may_be_missing=False)


def close(site: Hub, pull: dict, why: list[str], red: bool) -> None:
    """Out of the line. Red is written in it, so its pieces go alone next time; anything else may be joined again."""
    text = (pull["body"] or "") + (f"\n\n{RED}" if red else "") + "\n\nClosed: " + "; ".join(why)
    site.ask("PATCH", f"{site.repo}/pulls/{pull['number']}", {"state": "closed", "body": text})


def merge(site: Hub, rules: dict, pull: dict, fresh: Callable[[], object]) -> str:
    """The papers take minutes to read, so what can change meanwhile is read once more, main last. After that GitHub
    itself refuses a branch that is behind main, which site.required() makes sure of."""
    head, said = pull["head"]["sha"], paper_of(site, pull)
    if not ours(pull) or not by_score(said):
        raise Trouble("only a batch approved by the score, from this repository, is merged here")
    fresh()
    for s in said:
        now = site.get(f"pulls/{s['number']}")
        if now["state"] != "open" or now["head"]["sha"] != s["commit"] or site.held(now, rules):
            raise Trouble(f"#{s['number']} was changed, closed or held back meanwhile")
    state, why = site.state(head, yes_may_be_missing=False)
    if state != OK:
        raise Trouble("; ".join(why))
    if off := site.why_off(rules):
        raise Trouble(off)
    site.refresh()
    if not says(site.root, "merge-base", "--is-ancestor", site.base, head):
        raise Trouble("main has moved since the join")
    done = site.ask("PUT", f"{site.repo}/pulls/{pull['number']}/merge", {"sha": head, "merge_method": "merge"})
    if not done.get("merged"):
        raise Trouble("GitHub did not merge it")
    return done["sha"]


def go_live(site: Hub, rules: dict, rows: list | None, branch: str, fresh: Callable[[], object] = lambda: None) -> int:
    """One step. Nothing is approved, joined or merged while the switch is off."""
    try:
        site.refresh()
        tell_what_was_missed(site, rules)
        if off := site.why_off(rules):
            print(f"Automatic go-live is {off}. Nothing was approved, joined or merged.")
            return 0
        waiting = [p for p in site.pages("pulls?state=open&sort=created&direction=asc") if p["title"].startswith(TITLE)
                   and p["head"]["ref"] == branch and ours(p)]
        for pull in waiting:
            site.refresh(pull["head"]["sha"])
            if not by_score(paper_of(site, pull)):
                print(f"#{pull['number']} doesn't rest on the score alone, so a person's thread merges it, not this.")
                return 0
            state, why = not_ready(site, rules, rows, pull)
            if state == OK:
                tell(site, rules, pull, merge(site, rules, pull, fresh))
            elif state in (BAD, STOPPED, "old"):
                close(site, pull, why, red=state == BAD)
                print(f"#{pull['number']} was closed, nothing merged: {'; '.join(why)}")
            else:
                print(f"#{pull['number']} is waiting: {'; '.join(why)}")
            return 0
        red = site.red_before()
        failed_alone = {g[0] for g in red if len(g) == 1}
        ready = [p for p in site.pieces(rules, rows)
                 if cg.route(p, rules)[0] == cg.LIVE and p.commit not in failed_alone]
        groups = cg.batches(ready, rules["most_together"], frozenset(c for g in red for c in g), rules)
        if not groups:
            print("Nothing scores high enough to go live by itself now.")
            return 0
        number = open_batch(site, rules, groups[0], branch)
        print(f"Opened #{number} with {', '.join(f'#{p.number}' for p in groups[0])}. "
              "Run this again when GitHub's checks are done.")
        return 0
    except Trouble as err:
        print(f"Stopped: {err}")
        return 1


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("do", choices=("try", "join"))
    ap.add_argument("--pulls", type=int, nargs="+", required=True)
    ap.add_argument("--test", default="")
    ap.add_argument("--yes", default="")
    ap.add_argument("--branch", default="")
    ap.add_argument("--history", type=Path)
    a = ap.parse_args()
    rules, site = cg.settings(), Hub(cg.ROOT)
    try:
        pulls = [site.get(f"pulls/{n}") for n in dict.fromkeys(a.pulls)]
        site.refresh(*(p["head"]["sha"] for p in pulls))
        if a.do == "try":
            if not a.test:
                ap.error("try needs --test")
            pieces = [Piece(p["number"], p["title"], p["head"]["ref"], p["head"]["sha"]) for p in pulls]
            got = isolate(pieces, tested_here(site, a.test))
            name = {k: [f"#{p.number}" for p in got[k]] for k in ("bad", "clean")}
            pairs = [" with ".join(f"#{p.number}" for p in pair) for pair in got["pairs"]]
            print(f"green together: {got['green']}. Red alone: {', '.join(name['bad']) or 'none'}. Red only as a pair: "
                  f"{', '.join(pairs) or 'none'}. Fine together: {', '.join(name['clean']) or 'none'}.")
            return 0 if got["green"] else 1
        if not bc.MESSAGE.fullmatch(a.yes) or not a.branch or a.history is None:
            ap.error("join needs --yes with the message id, --branch and --history")
        rows = cg.fresh_rows(a.history, rules["history_max_age_minutes"])
        number = open_batch(site, rules, [site.piece(p, rules, rows) for p in pulls], a.branch, a.yes)
        print(f"Opened #{number}. Nothing was merged. The go-live thread merges it, after checking the owner's yes.")
        return 0
    except Trouble as err:
        print(f"Stopped: {err}")
        return 1


if __name__ == "__main__":
    sys.exit(main())
