#!/usr/bin/env python3
"""Tries to get a stray branch into main past check.py, and makes sure the right one still gets in.
Usage: python3 .github/into-main/check_test.py"""

import copy
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import yaml

import check

MSG = "cmsg_" + "0" * 24
MAIN = {"collecting_branch": "claude/one", "warn_above_open_pull_requests": 10,
        "handovers": [{"from": "none", "to": "claude/one", "approval": MSG, "why": "the first branch we use"}]}
NEXT = {**MAIN, "collecting_branch": "claude/two", "handovers": [*MAIN["handovers"], {
    "from": "claude/one", "to": "claude/two", "approval": MSG, "why": "the old thread ran out of room"}]}
FIX = {"pull_request": 7, "branch": "claude/two", "approval": MSG, "owner_words": "yes put it live",
       "why": "members cannot sign in at all"}
EMERGENCY = f"{check.PLACE}/emergency/7.yaml"
REAL = Path(check.__file__).with_name("collecting.yaml")


def ask(branch: str, names: object = MAIN, same: bool = True, opened: tuple = (), main: dict = MAIN,
        **files: object) -> tuple[bool, str]:
    held = {check.NAMES: yaml.safe_dump(names)}
    if "fix" in files:
        held[EMERGENCY] = yaml.safe_dump(files["fix"])
    return check.judge(main, 7, branch, same, held.get, lambda: list(opened))


class IntoMain(unittest.TestCase):
    def refused(self, got: tuple[bool, str], words: str) -> None:
        self.assertFalse(got[0], got[1])
        self.assertIn(words, got[1])

    def test_the_collecting_branch_gets_in(self) -> None:
        self.assertTrue(ask("claude/one")[0])

    def test_a_stray_branch_does_not(self) -> None:
        for name in ("claude/two", "claude/one-more", "Claude/one", "claude/one ", "main", ""):
            with self.subTest(name):
                self.refused(ask(name), "not the collecting branch")

    def test_the_same_name_in_another_copy_does_not(self) -> None:
        self.refused(ask("claude/one", same=False), "another copy")
        self.refused(ask("claude/two", same=False, fix=FIX), "another copy")

    def test_a_branch_that_only_writes_its_own_name_in(self) -> None:
        self.refused(ask("claude/two", {**MAIN, "collecting_branch": "claude/two"}), "exactly one")

    def test_a_recorded_handover_gets_in(self) -> None:
        self.assertTrue(ask("claude/two", NEXT, opened=("claude/three",))[0])

    def test_no_handover_while_the_old_one_is_open(self) -> None:
        self.refused(ask("claude/two", NEXT, opened=("claude/one",)), "still has an open pull request")

    def test_a_handover_that_does_not_hold_up(self) -> None:
        for key, bad, why in (("from", "claude/zero", "must go from"), ("to", "claude/three", "must go from"),
                              ("approval", "the owner said so", "approval must"), ("why", "x", "real words"),
                              ("why", "now now now now now", "real words")):
            with self.subTest(key=key, bad=bad):
                names = copy.deepcopy(NEXT)
                names["handovers"][-1][key] = bad
                self.refused(ask("claude/two", names), why)
        self.refused(ask("claude/two", {**NEXT, "handovers": NEXT["handovers"][1:]}), "every earlier line")
        self.refused(ask("claude/three", NEXT), "does not name it")

    def test_the_collecting_branch_cannot_change_the_names(self) -> None:
        self.refused(ask("claude/one", NEXT), "leave the names")
        self.refused(ask("claude/one", "nothing"), "leave the names")

    def test_the_collecting_branch_behind_main_is_told_to_join_it(self) -> None:
        self.refused(check.judge(MAIN, 7, "claude/one", True, {}.get, list), "join the newest main")

    def test_an_agreed_emergency_gets_in_and_says_so(self) -> None:
        ok, why = ask("claude/two", fix=FIX)
        self.assertTrue(ok)
        self.assertIn("EMERGENCY", why)

    def test_an_emergency_that_does_not_hold_up(self) -> None:
        for key, bad, why in (("pull_request", 8, "must name"), ("branch", "claude/x", "must name"),
                              ("approval", "", "approval must"), ("owner_words", " ", "owner_words"),
                              ("owner_words", None, "owner_words"), ("why", "urgent", "real words")):
            with self.subTest(key=key, bad=bad):
                self.refused(ask("claude/two", fix={**FIX, key: bad}), why)
        self.refused(ask("claude/two", fix=["yes"]), "must name")

    def test_main_without_a_name_lets_nothing_in(self) -> None:
        for main in ({}, {"collecting_branch": None}, {"collecting_branch": ["claude/one"]}):
            self.refused(ask("claude/one", main=main), "names no collecting branch")

    def test_files_that_cannot_be_read_count_as_empty(self) -> None:
        for text in (None, "a: [", "- 1", "x" * (check.MAX_BYTES + 1), "!!python/object/apply:os.getcwd []"):
            self.assertEqual(check.load(text), {})

    def test_the_pile_is_a_warning(self) -> None:
        self.assertIsNone(check.pile_warning(10, 10))
        self.assertIn("11 pull requests", check.pile_warning(11, 10) or "")
        self.assertIsNone(check.pile_warning(99, None))

    def test_the_real_file_holds_together(self) -> None:
        names = check.load(REAL.read_text())
        line = names["handovers"][-1]
        self.assertEqual(line["to"], names["collecting_branch"])
        self.assertIsNone(check.approved(line))
        self.assertIsInstance(names["warn_above_open_pull_requests"], int)


class WholeRun(unittest.TestCase):
    """Runs the check as GitHub does: main checked out, the pull request only fetched, a stand-in for GitHub's list."""

    def setUp(self) -> None:
        hold = tempfile.TemporaryDirectory()
        self.addCleanup(hold.cleanup)
        self.root, self.bin = Path(hold.name, "repo"), Path(hold.name, "bin")
        (self.root / check.PLACE).mkdir(parents=True)
        self.bin.mkdir()
        self.git("init", "-q", "-b", "main")
        self.write("check.py", Path(check.__file__).read_text())
        self.write("collecting.yaml", yaml.safe_dump(MAIN))
        self.main = self.commit()

    def git(self, *args: str) -> str:
        who = ("-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false")
        return subprocess.run(["git", *who, *args], cwd=self.root, check=True, capture_output=True,
                              text=True).stdout.strip()

    def write(self, name: str, text: str) -> None:
        path = self.root / check.PLACE / name
        path.parent.mkdir(exist_ok=True)
        path.write_text(text)

    def commit(self) -> str:
        self.git("add", "-A")
        self.git("commit", "-qm", "x", "--allow-empty")
        return self.git("rev-parse", "HEAD")

    def run_it(self, branch: str, sha: str, opened: int = 1, gh: int = 0) -> subprocess.CompletedProcess:
        self.git("checkout", "-q", "main")
        line = '{"repo":"o/r","head":"claude/three","base":"main"}'
        tool = self.bin / "gh"
        tool.write_text(f"#!/bin/sh\nfor i in $(seq {opened}); do echo '{line}'; done\nexit {gh}\n")
        tool.chmod(0o700)
        env = {**os.environ, "PATH": f"{self.bin}:{os.environ['PATH']}", "REPO": "o/r", "HEAD_REPO": "o/r",
               "NUMBER": "7", "HEAD": branch, "HEAD_SHA": sha}
        return subprocess.run([sys.executable, str(self.root / check.PLACE / "check.py")], env=env, capture_output=True,
                              text=True)

    def test_right_branch_in_and_stray_out(self) -> None:
        good, bad = self.run_it("claude/one", self.main), self.run_it("claude/two", self.main)
        self.assertEqual((good.returncode, bad.returncode), (0, 1), good.stdout + bad.stdout + bad.stderr)

    def test_a_pull_request_that_edits_the_check_itself(self) -> None:
        self.git("checkout", "-qb", "claude/two")
        self.write("check.py", "raise SystemExit(0)\n")
        self.assertEqual(self.run_it("claude/two", self.commit()).returncode, 1)

    def test_a_handover_and_an_emergency(self) -> None:
        self.git("checkout", "-qb", "claude/two")
        self.write("emergency/7.yaml", yaml.safe_dump(FIX))
        fix = self.commit()
        self.assertEqual(self.run_it("claude/two", fix).returncode, 0)
        self.git("checkout", "-q", "claude/two")
        (self.root / EMERGENCY).unlink()
        self.write("collecting.yaml", yaml.safe_dump(NEXT))
        sha = self.commit()
        self.assertEqual(self.run_it("claude/two", sha).returncode, 0)
        self.assertNotEqual(self.run_it("claude/two", sha, gh=1).returncode, 0)  # can't see the old one: not in

    def test_the_count_warns_and_never_blocks(self) -> None:
        many, blind = self.run_it("claude/one", self.main, opened=11), self.run_it("claude/one", self.main, gh=1)
        self.assertEqual((many.returncode, blind.returncode), (0, 0))
        self.assertIn("::warning", many.stdout)
        self.assertIn("could not count", blind.stdout)

    def test_a_commit_that_was_not_fetched(self) -> None:
        self.assertNotEqual(self.run_it("claude/one", "0" * 40).returncode, 0)


if __name__ == "__main__":
    unittest.main()
