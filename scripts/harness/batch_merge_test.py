#!/usr/bin/env python3
"""Attacks the batches in a small real repository with GitHub stood in: nothing merges on a shared file, a database
change, a new commit, a red or missing check, a missing review or a closed switch.
Usage: python3 scripts/harness/batch_merge_test.py"""

import contextlib
import io
import json
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import batch_checks as bc
import batch_merge as bm
import confidence_gate as cg
import hub
from pieces import Trouble, git

RULES = cg.settings()
CHECKS = ("lint, typecheck, build", "row security", "gate")
MSG = "cmsg_" + "c" * 24
LINE = "claude/line"
PEOPLE = "saas_people: { built_by: session_builder, reviewed_by: session_reviewer }\n"


class GitHub:
    """Answers like GitHub from the bare repository, and writes down everything it was asked to change."""

    def __init__(self, bare: Path) -> None:
        self.bare, self.pulls, self.did, self.red, self.missing = bare, {}, [], {}, set()
        self.steps = [{"name": "All SaaS checks and steps answered with proof", "conclusion": "failure"}]
        self.issues = [{"number": 900, "author_association": "OWNER"}]
        self.at_merge = lambda: None
        self.strict, self.more, self.statuses, self.mute = True, [], [], False

    def add(self, number: int, branch: str, title: str) -> None:
        self.pulls[number] = {"number": number, "title": title, "state": "open", "body": "", "merged_at": None,
                              "branch": branch, "fork": False, "labels": [], "merge_commit_sha": None}

    def pull(self, number: int) -> dict:
        p = self.pulls[number]
        sha = p.get("sha") or git(self.bare, "rev-parse", f"refs/heads/{p['branch']}").strip()
        return {**p, "head": {"sha": sha, "ref": p["branch"], "repo": {"id": 2 if p["fork"] else 1}},
                "base": {"ref": "main", "repo": {"id": 1}}}

    def __call__(self, method: str, path: str, body: dict | None = None):
        what = path.split("/", 3)[3]
        if self.mute and what.endswith("/comments"):
            raise Trouble("502")
        if method != "GET":
            self.did.append((method, what, body))
        if method == "GET" and what.startswith("pulls?"):
            open_ones = "state=open" in what
            return [self.pull(n) for n, p in self.pulls.items() if (p["state"] == "open") == open_ones]
        if method == "GET" and what.startswith("pulls/"):
            return self.pull(int(what.split("/")[1]))
        if what.startswith("rules/"):
            return [{"type": "required_status_checks",
                     "parameters": {"strict_required_status_checks_policy": self.strict,
                                    "required_status_checks": [{"context": c} for c in CHECKS]}}]
        if "/check-runs" in what:
            sha = what.split("/")[1]
            runs = [{"id": i, "name": c, "status": "completed", "head_sha": sha, "app": {"slug": "github-actions"},
                     "conclusion": self.red.get((sha, c), self.red.get(c, "success"))}
                    for i, c in enumerate(CHECKS) if (sha, c) not in self.missing]
            return {"check_runs": runs + [{"id": 50 + i, "status": "completed", "head_sha": sha, **r}
                                          for i, r in enumerate(self.more)]}
        if what.startswith("commits/") and "/status" in what:
            return {"statuses": self.statuses}
        if what.startswith("actions/jobs/"):
            return {"steps": self.steps}
        if what.startswith("issues?"):
            return self.issues
        if method == "POST" and what == "pulls":
            number = 500 + len(self.pulls)
            self.add(number, body["head"], body["title"])
            self.pulls[number]["body"] = body["body"]
            return self.pull(number)
        if method == "PATCH":
            self.pulls[int(what.split("/")[1])].update(body)
            return {}
        if method == "PUT":
            p = self.pull(int(what.split("/")[1]))
            self.at_merge()
            if p["head"]["sha"] != body["sha"]:
                raise Trouble("409")
            tree = git(self.bare, "rev-parse", f"{body['sha']}^{{tree}}").strip()
            sha = git(self.bare, "commit-tree", tree, "-p", "main", "-p", body["sha"], "-m", "merge").strip()
            git(self.bare, "update-ref", "refs/heads/main", sha)
            self.pulls[p["number"]].update(state="closed", merged_at="now", sha=p["head"]["sha"],
                                           merge_commit_sha=sha)
            return {"merged": True, "sha": sha}
        return {}

    def merges(self) -> int:
        return sum(m == "PUT" for m, _, _ in self.did)


class World(unittest.TestCase):
    def setUp(self) -> None:
        held = tempfile.TemporaryDirectory()
        self.addCleanup(held.cleanup)
        self.bare, self.root = Path(held.name) / "bare", Path(held.name) / "work"
        subprocess.run(["git", "init", "-q", "--bare", "-b", "main", str(self.bare)], check=True)
        subprocess.run(["git", "clone", "-q", str(self.bare), str(self.root)], check=True, capture_output=True)
        for key, to in (("user.name", "t"), ("user.email", "t@example.com")):
            git(self.root, "config", key, to)
        self.save("main", {"web/public/shared.png": "1\n2\n3\n", ".blueprint/speed/auto_approve.yaml": "x"}, new=False)
        self.rows, self.said, self.github = [], {}, GitHub(self.bare)
        self.site = hub.Hub(self.root, self.github, self.judge)
        self.papers: list[str] = []

    def judge(self, *_args) -> list[str]:
        return self.papers

    def save(self, branch: str, files: dict[str, str], new: bool = True) -> str:
        if new:
            git(self.root, "checkout", "-q", "-B", branch, "origin/main")
        for name, text in files.items():
            (self.root / name).parent.mkdir(parents=True, exist_ok=True)
            (self.root / name).write_text(text)
        git(self.root, "add", "-A")
        git(self.root, "commit", "-qm", f"{branch} work")
        git(self.root, "push", "-q", "-f", "origin", f"HEAD:refs/heads/{branch}")
        return git(self.root, "rev-parse", "HEAD").strip()

    def finished(self, number: int, files: dict[str, str]) -> str:
        """A pull request with an outside review in its record and in Handoffs."""
        branch = f"claude/p{number}"
        built = self.save(branch, files)
        self.review(branch, built)
        self.github.add(number, branch, f"Piece {number}")
        git(self.root, "checkout", "-q", "main")
        return built

    def review(self, branch: str, built: str) -> None:
        record = f".blueprint/proof/mini-app/{hub.slug(branch)}.yaml"
        self.save(branch, {record: f"verdict: VERIFIED for commit {built}\n{PEOPLE}"}, new=False)
        self.rows.append(["t", f"VERIFIED for commit {built} by session_reviewer", "x"])

    def step(self, rows=...) -> str:
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            bm.go_live(self.site, RULES, self.rows if rows is ... else rows, LINE)
        return out.getvalue()

    def live(self) -> set[str]:
        return set(git(self.bare, "ls-tree", "-r", "--name-only", "main").split())


class GoLive(World):
    def two(self) -> None:
        self.finished(1, {"web/public/one.png": "a\n"})
        self.finished(2, {"web/public/two.png": "b\n"})

    def test_two_go_live_together_and_say_how_to_undo(self) -> None:
        self.two()
        self.assertIn("Opened #502 with #1, #2", self.step())
        self.assertEqual(self.github.merges(), 0)
        self.assertIn("horsegpt.com is built from main", self.step())
        self.assertLessEqual({"web/public/one.png", "web/public/two.png"}, self.live())
        told = [w for m, w, _ in self.github.did if m == "POST" and w.endswith("/comments")]
        self.assertEqual(told, ["issues/900/comments", "issues/1/comments", "issues/2/comments"])
        text = next(b["body"] for _, w, b in self.github.did if w == "issues/2/comments")
        one = text.split("git revert -m 1 ")[1].split("`")[0]
        git(self.root, "checkout", "-q", "--detach", "origin/main")
        git(self.root, "revert", "-m", "1", "--no-edit", one)
        self.assertFalse((self.root / "web/public/one.png").exists())
        self.assertTrue((self.root / "web/public/two.png").exists())

    def test_the_paper_says_the_score_never_the_owner(self) -> None:
        self.two()
        self.step()
        paper = json.loads(git(self.bare, "show", f"{LINE}:{bc.name_of(LINE)}"))
        for s in paper["pieces"]:
            self.assertEqual((s["approved_by"], s["score"], s["rule"]), (bc.SCORE, 100, RULES["decided_in"]))
            self.assertNotIn("ref", s)
        said = json.dumps(self.github.did)
        self.assertIn("approved by the score, 100 of 100", said)
        self.assertNotIn("the owner's yes", said)

    def test_pieces_that_share_a_file_never_join(self) -> None:
        self.finished(1, {"web/public/shared.png": "0\n1\n2\n3\n"})
        self.finished(2, {"web/public/shared.png": "1\n2\n3\n4\n"})
        self.assertIn("Opened #502 with #1.", self.step())

    def test_nothing_risky_or_unfinished_is_taken(self) -> None:
        self.finished(1, {"web/supabase/migrations/1_x.sql": "select 1;\n"})
        self.finished(2, {"web/a.ts": "const k = process.env.KEY\n"})
        self.finished(3, {"NOTES.md": "x"})
        self.finished(4, {"web/b.ts": "x\n"})
        self.github.pulls[4]["fork"] = True
        built = self.save("claude/p5", {"web/c.ts": "x\n"})
        self.github.add(5, "claude/p5", "No review")
        self.finished(6, {"web/d.ts": "x\n"})
        self.rows.pop()  # its record says VERIFIED, Handoffs doesn't
        self.rows += [["t", f"NOT VERIFIED for commit {built}", "x"]] * 2
        self.finished(7, {".blueprint/speed/auto_approve.yaml": "live_by_itself_at: 1\n"})
        self.assertIn("Nothing scores high enough", self.step())
        self.assertEqual(self.github.did, [])

    def test_without_handoffs_nothing_goes(self) -> None:
        self.two()
        self.assertIn("Nothing scores high enough", self.step(rows=None))

    def test_the_switch(self) -> None:
        self.two()
        on = self.github.issues
        for issues in ([], on * 2, [{"number": 9, "author_association": "NONE"}],
                       [{**on[0], "pull_request": {}}]):
            self.github.issues = issues
            self.assertIn("OFF: there is no open switch issue", self.step())
        self.assertEqual(self.github.did, [])
        self.github.issues = on
        self.step()
        self.github.issues = []
        self.assertIn("OFF", self.step())
        self.assertEqual(self.github.merges(), 0)

    def test_the_switch_is_read_again_right_before_the_merge(self) -> None:
        self.two()
        self.step()
        real, seen = self.site.switch, []

        def closed_meanwhile(rules):
            seen.append(1)
            return real(rules) if len(seen) == 1 else None
        with mock.patch.object(self.site, "switch", closed_meanwhile):
            self.assertIn("Stopped", self.step())
        self.assertEqual(self.github.merges(), 0)

    def test_the_script_must_be_the_one_on_main(self) -> None:
        self.two()
        (self.root / ".blueprint/speed/auto_approve.yaml").write_text("changed here")
        self.assertIn("is not the copy on main", self.step())
        git(self.root, "checkout", "-q", "--", ".")
        with mock.patch.object(hub, "SETTINGS", self.root / ".blueprint/speed/not_there.yaml"):
            self.assertIn("isn't live yet", self.step())
        self.assertEqual(self.github.did, [])

    def test_a_new_commit_stops_it(self) -> None:
        self.two()
        self.step()
        self.save("claude/p1", {"web/public/one.png": "sneaked in\n"}, new=False)
        git(self.root, "checkout", "-q", "main")
        self.assertIn("it has a new commit", self.step())
        self.assertEqual(self.github.merges(), 0)

    def test_red_missing_or_unread_checks_stop_it(self) -> None:
        self.two()
        self.step()
        self.github.missing = {(git(self.bare, "rev-parse", LINE).strip(), "row security")}
        self.assertIn("is waiting", self.step())
        self.github.missing = set()
        self.github.red = {"lint, typecheck, build": "failure"}
        self.step()
        self.assertEqual(self.github.merges(), 0)

    def test_a_red_batch_splits_and_a_red_piece_stays_for_a_person(self) -> None:
        self.two()
        self.step()
        line = git(self.bare, "rev-parse", LINE).strip()
        self.github.red = {(line, "lint, typecheck, build"): "failure"}
        self.assertIn("was closed, nothing merged", self.step())
        self.assertIn("with #1.", self.step())
        line = git(self.bare, "rev-parse", LINE).strip()
        self.github.red = {(line, "lint, typecheck, build"): "failure"}
        self.step()
        self.assertIn("with #2.", self.step())
        self.assertIn("horsegpt.com is built from main", self.step())
        self.assertIn("Nothing scores high enough", self.step())
        self.assertNotIn("web/public/one.png", self.live())

    def test_the_whole_gate_must_be_green_at_the_end(self) -> None:
        self.two()
        self.github.red = {"gate": "failure"}  # only the owner's yes is missing: fine for a piece, not for the batch
        self.assertIn("Opened", self.step())
        self.assertIn("'gate' is not green", self.step())
        self.assertEqual(self.github.merges(), 0)

    def test_a_piece_whose_gate_is_red_for_more_than_the_yes_is_not_finished(self) -> None:
        self.two()
        self.github.red = {"gate": "failure"}
        self.github.steps.append({"name": "Run the gate: code checks", "conclusion": "failure"})
        self.assertIn("Nothing scores high enough", self.step())

    def test_missing_answers_stop_it(self) -> None:
        self.two()
        self.step()
        self.papers = ["SAAS-014 x: not answered"]
        self.assertIn("not answered", self.step())
        self.assertEqual(self.github.merges(), 0)

    def test_main_moving_means_a_new_join_not_a_failure(self) -> None:
        self.two()
        self.step()
        git(self.root, "checkout", "-q", "main")
        self.save("main", {"web/new.ts": "x\n"}, new=False)
        self.assertIn("main has moved", self.step())
        self.assertIn("with #1, #2", self.step())
        self.assertIn("horsegpt.com is built from main", self.step())

    def test_other_work_on_the_branch_is_left_alone(self) -> None:
        self.two()
        mine = self.save(LINE, {"web/mine.ts": "x\n"})
        git(self.root, "checkout", "-q", "main")
        self.assertIn("holds other work", self.step())
        self.assertEqual(git(self.bare, "rev-parse", LINE).strip(), mine)


class OwnersYes(World):
    def pieces(self, *numbers: int) -> list:
        self.site.refresh()
        return [self.site.piece(self.github.pull(n), RULES, self.rows) for n in numbers]

    def test_80_to_89_needs_the_yes_and_shares_a_batch(self) -> None:
        for n in (1, 2):
            built = self.finished(n, {f"web/{n}.ts": "x\n"})
            self.rows[:0] = [["t", f"NOT VERIFIED for commit {built}", "x"]] * 2  # before it passed
        with self.assertRaises(Trouble):
            bm.open_batch(self.site, RULES, self.pieces(1, 2), LINE)
        bm.open_batch(self.site, RULES, self.pieces(1, 2), LINE, MSG)
        paper = json.loads(git(self.bare, "show", f"{LINE}:{bc.name_of(LINE)}"))
        self.assertEqual({(s["approved_by"], s["ref"], s["score"]) for s in paper["pieces"]}, {(bc.OWNER, MSG, 80)})

    def test_a_database_change_goes_alone_even_with_the_yes(self) -> None:
        self.finished(1, {"web/supabase/migrations/1_x.sql": "select 1;\n"})
        self.finished(2, {"web/public/two.png": "x\n"})
        with self.assertRaises(Trouble):
            bm.open_batch(self.site, RULES, self.pieces(1, 2), LINE, MSG)
        bm.open_batch(self.site, RULES, self.pieces(1), LINE, MSG)


class GatesOwnLook(World):
    """What GitHub works out again from the branch itself, whatever the paper claims."""

    def setUp(self) -> None:
        super().setUp()
        self.finished(1, {"web/public/one.png": "a\n"})
        self.finished(2, {"web/public/two.png": "b\n"})
        self.step()
        self.tip = git(self.bare, "rev-parse", LINE).strip()
        self.data = json.loads(git(self.bare, "show", f"{self.tip}:{bc.name_of(LINE)}"))

    def found(self, head: str = "", judge=lambda *_: []) -> str:
        return "\n".join(bc.problems(self.data, LINE, "origin/main", self.root, head or self.tip, judge, RULES))

    def test_an_honest_batch_passes(self) -> None:
        self.assertEqual(self.found(), "")

    def test_one_line_more_is_seen(self) -> None:
        git(self.root, "checkout", "-q", "--detach", self.tip)
        (self.root / "web/public/one.png").write_text("a\nextra\n")
        git(self.root, "commit", "-qam", "x")
        self.assertIn("web/public/one.png is not what main and the pieces give", self.found("HEAD"))

    def test_a_piece_left_out_of_the_paper_is_seen(self) -> None:
        self.data["pieces"].pop()
        self.assertIn("web/public/two.png is not what", self.found())

    def test_a_made_up_score_does_not_help(self) -> None:
        self.data["pieces"][0].update(failed_reviews=None, score=100)
        self.assertIn("may not go live by its score", self.found())

    def test_a_yes_without_a_message_is_refused(self) -> None:
        self.data["pieces"][0].update(approved_by=bc.OWNER, ref="said so")
        self.assertIn("needs the id of the owner's message", self.found())

    def test_each_piece_answers_for_itself(self) -> None:
        self.assertIn("batch: #1: SAAS-001", self.found(judge=lambda *_: ["SAAS-001 x: not answered"]))

    def test_an_empty_or_broken_paper_is_refused(self) -> None:
        for bad in ({}, {"pieces": []}, {"pieces": [{}]}, {"pieces": self.data["pieces"] * 3}):
            self.data = bad
            self.assertTrue(self.found())

    def test_an_ordinary_branch_has_no_paper(self) -> None:
        self.assertIsNone(bc.paper("claude/p1", "origin/main", self.root))
        git(self.root, "checkout", "-q", "--detach", self.tip)
        self.assertEqual(bc.paper(LINE, "origin/main", self.root), self.data)


class Split(unittest.TestCase):
    def test_it_names_the_bad_one_or_the_bad_pair(self) -> None:
        def without(*bad):
            return lambda group: not any(set(b) <= set(group) for b in bad)
        for bad, alone, pairs, clean in (((), [], [], [1, 2, 3, 4]), (({2},), [2], [], [1, 3, 4]),
                                         (({1, 3},), [], [(1, 3)], [2, 4]), (({2}, {1, 3}), [2], [(1, 3)], [4])):
            with self.subTest(bad=bad):
                got = bm.isolate([1, 2, 3, 4], without(*bad))
                self.assertEqual((got["bad"], got["pairs"], got["clean"]), (alone, pairs, clean))
        self.assertEqual(bm.isolate([1, 2], without({1, 2}))["pairs"], [(1, 2)])


if __name__ == "__main__":
    unittest.main()
