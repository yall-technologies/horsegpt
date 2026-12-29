#!/usr/bin/env python3
"""Tries to get a stray branch into main past check.py, and makes sure the right one still gets in.
Usage: python3 .github/into-main/check_test.py"""

import fnmatch
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import yaml

import check

MSG = "cmsg_" + "0" * 24


def names(branch: str, why: str = "the old thread ran out of room") -> dict:
    return {"collecting": {"branch": branch, "why": why}, "warn_above_open_pull_requests": 10}


MAIN = names("claude/one", "the first branch we use")
NEXT = names("claude/two")
FIX = {"pull_request": 7, "branch": "claude/two", "approval": MSG, "owner_words": "yes put it live",
       "why": "members cannot sign in at all"}
EMERGENCY = f"{check.PLACE}/emergency/7.yaml"
HOME = ".github/into-main"
PLAYBOOKS = [yaml.safe_load(p.read_text())["triggers"]["paths"]
             for p in (check.ROOT / ".blueprint/playbooks").glob("[a-z]*.yaml") if p.name != "lock.yaml"]
REAL = check.ROOT / check.NAMES


def ask(branch: str, mine: object = MAIN, same: bool = True, rivals: tuple = (), main: dict = MAIN,
        **files: object) -> tuple[bool, str]:
    held = {check.NAMES: yaml.safe_dump(mine)}
    if "fix" in files:
        held[EMERGENCY] = yaml.safe_dump(files["fix"])
    return check.judge(main, 7, branch, same, held.get, lambda: list(rivals))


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

    def test_a_handover_is_one_line_and_works_again_before_the_first_merged(self) -> None:
        self.assertTrue(ask("claude/two", NEXT)[0])
        self.assertTrue(ask("claude/three", names("claude/three"))[0])  # main still names claude/one

    def test_two_that_name_themselves_are_both_refused(self) -> None:
        for branch, mine in (("claude/one", MAIN), ("claude/two", NEXT)):
            with self.subTest(branch):
                self.refused(ask(branch, mine, rivals=(8, 9)), "pull request 8, 9 also names itself")

    def test_a_handover_that_does_not_hold_up(self) -> None:
        for why in ("x", "now now now now now", "", None, 5):
            with self.subTest(why=why):
                self.refused(ask("claude/two", names("claude/two", why)), "real words")
        self.refused(ask("claude/two", names("claude/two", MAIN["collecting"]["why"])), "still the reason")
        self.refused(ask("claude/one", NEXT), "not the collecting branch")

    def test_a_names_file_that_is_missing_or_broken(self) -> None:
        self.refused(check.judge(MAIN, 7, "claude/one", True, {}.get, list), "missing or can't be read")
        for bad in ("nothing", {}, {"collecting": "claude/one"}, {"collecting": {"branch": ["claude/one"]}}):
            with self.subTest(bad=bad):
                self.refused(ask("claude/one", bad), "missing or can't be read")

    def test_main_with_a_broken_file_can_be_mended(self) -> None:
        for main in ({}, {"collecting": None}, {"collecting": {"branch": ["x"]}}):
            with self.subTest(main=main):
                self.assertTrue(ask("claude/one", main=main)[0])
                self.refused(ask("claude/two", main=main), "not the collecting branch")
                self.assertTrue(ask("claude/two", main=main, fix=FIX)[0])

    def test_an_agreed_emergency_gets_in_and_says_so(self) -> None:
        for mine in (MAIN, "broken", names("claude/zero")):
            ok, why = ask("claude/two", mine, rivals=(8,), fix=FIX)
            self.assertTrue(ok)
            self.assertIn("EMERGENCY", why)

    def test_an_emergency_that_does_not_hold_up(self) -> None:
        for key, bad, why in (("pull_request", 8, "must name"), ("branch", "claude/x", "must name"),
                              ("approval", "", "approval must"), ("owner_words", " ", "owner_words"),
                              ("owner_words", None, "owner_words"), ("why", "urgent", "real words")):
            with self.subTest(key=key, bad=bad):
                self.refused(ask("claude/two", fix={**FIX, key: bad}), why)
        self.refused(ask("claude/two", fix=["yes"]), "must name")

    def test_files_that_cannot_be_read_count_as_empty(self) -> None:
        for text in (None, "a: [", "- 1", "x" * (check.MAX_BYTES + 1), "!!python/object/apply:os.getcwd []",
                     "when: 2026-13-45", "[" * 9000):
            self.assertEqual(check.load(text), {})

    def test_the_pile_is_a_warning(self) -> None:
        self.assertIsNone(check.pile_warning(10, 10))
        self.assertIn("11 pull requests", check.pile_warning(11, 10) or "")
        self.assertIsNone(check.pile_warning(99, None))

    def test_the_real_file_holds_together(self) -> None:
        real = check.load(REAL.read_text())
        branch, why = check.collecting(real)
        self.assertRegex(str(branch), r"^claude/[\w-]+$")
        self.assertTrue(check.real_words(why))
        self.assertIsInstance(real["warn_above_open_pull_requests"], int)

    def test_app_work_can_carry_the_handover(self) -> None:
        """The gate refuses a rule file beside app work, so neither file a branch adds here may be one."""
        rules = yaml.safe_load((check.ROOT / "scripts/playbook/saas_departments.yaml").read_text())["rule_files"]
        for path in (check.NAMES, EMERGENCY):
            self.assertFalse(path.startswith(tuple(rules)), path)
            covered = [b for b in PLAYBOOKS if any(fnmatch.fnmatch(path, p) for p in b if "/" in p)]
            self.assertTrue(covered, f"{path}: no playbook covers it")
        self.assertTrue(f"{HOME}/check.py".startswith(tuple(rules)))


class WholeRun(unittest.TestCase):
    """Runs the check as GitHub does: main checked out, the pull request only fetched, stand-ins for
    GitHub's list and its copy of the repository."""

    def setUp(self) -> None:
        hold = tempfile.TemporaryDirectory()
        self.addCleanup(hold.cleanup)
        self.root, self.bin = Path(hold.name, "repo"), Path(hold.name, "bin")
        for place in (HOME, check.PLACE):
            (self.root / place).mkdir(parents=True)
        self.bin.mkdir()
        self.git("init", "-q", "-b", "main")
        (self.root / HOME / "check.py").write_text(Path(check.__file__).read_text())
        self.write("collecting.yaml", yaml.safe_dump(MAIN))
        self.main = self.commit()
        self.git("remote", "add", "origin", str(self.root))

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

    def branch(self, name: str, **files: str | None) -> str:
        """A new branch from main with these files; None takes one away. Gives its commit."""
        self.git("checkout", "-qb", name, "main")
        for file, text in files.items():
            if text is None:
                (self.root / check.PLACE / f"{file}.yaml").unlink()
            else:
                self.write(f"{file}.yaml", text)
        return self.commit()

    def run_it(self, branch: str, sha: str, others: dict | None = None, count: int = 0,
               gh: int = 0) -> subprocess.CompletedProcess:
        """others: branch to commit, for the other open pull requests. count: how many more, all aimed elsewhere."""
        self.git("checkout", "-q", "main")
        pulls = [(branch, sha, "main", 7), *((b, s, "main", 20 + i) for i, (b, s) in enumerate((others or {}).items())),
                 *(("claude/else", sha, "claude/one", 50 + i) for i in range(count))]
        rows = [json.dumps({"number": n, "repo": "o/r", "head": b, "sha": s, "base": base}) for b, s, base, n in pulls]
        tool = self.bin / "gh"
        tool.write_text("#!/bin/sh\ncat <<'END'\n" + "\n".join(rows) + f"\nEND\nexit {gh}\n")
        tool.chmod(0o700)
        env = {**os.environ, "PATH": f"{self.bin}:{os.environ['PATH']}", "REPO": "o/r", "HEAD_REPO": "o/r",
               "NUMBER": "7", "HEAD": branch, "HEAD_SHA": sha}
        return subprocess.run([sys.executable, str(self.root / HOME / "check.py")], env=env, capture_output=True,
                              text=True)

    def test_right_branch_in_and_stray_out(self) -> None:
        good, bad = self.run_it("claude/one", self.main), self.run_it("claude/two", self.main)
        self.assertEqual((good.returncode, bad.returncode), (0, 1), good.stdout + bad.stdout + bad.stderr)

    def test_a_pull_request_that_edits_the_check_itself(self) -> None:
        self.git("checkout", "-qb", "claude/two")
        (self.root / HOME / "check.py").write_text("raise SystemExit(0)\n")
        self.assertEqual(self.run_it("claude/two", self.commit()).returncode, 1)

    def test_two_handovers_before_anything_merged(self) -> None:
        two = self.branch("claude/two", collecting=yaml.safe_dump(NEXT))
        three = self.branch("claude/three", collecting=yaml.safe_dump(names("claude/three")))
        stray = {"claude/stray": two}  # carries claude/two's file, so it doesn't name itself
        self.assertEqual(self.run_it("claude/two", two, {"claude/one": self.main}).returncode, 1)  # one still open
        self.assertEqual(self.run_it("claude/two", two, stray).returncode, 0)  # one closed
        self.assertEqual(self.run_it("claude/three", three, {"claude/two": two}).returncode, 1)
        self.assertEqual(self.run_it("claude/two", two, {"claude/three": three}).returncode, 1)  # never both
        self.assertEqual(self.run_it("claude/three", three, stray).returncode, 0)  # two closed

    def test_an_answer_it_cannot_work_out_is_no(self) -> None:
        two = self.branch("claude/two", collecting=yaml.safe_dump(NEXT))
        self.assertNotEqual(self.run_it("claude/two", two, gh=1).returncode, 0)
        self.assertNotEqual(self.run_it("claude/two", two, {"claude/one": "0" * 40}).returncode, 0)

    def test_an_emergency_with_mains_file_good_broken_and_missing(self) -> None:
        def tries() -> None:
            fix = self.branch("claude/two", **{"emergency/7": yaml.safe_dump(FIX)})
            got = self.run_it("claude/two", fix, {"claude/one": self.main}, gh=1)  # GitHub's list is down as well
            self.assertEqual(got.returncode, 0, got.stdout + got.stderr)
            self.assertIn("EMERGENCY", got.stdout)
            stray = self.run_it("claude/stray", self.git("rev-parse", "main"))
            self.assertEqual(stray.returncode, 1)
            self.assertNotIn("Traceback", stray.stderr)
            self.git("branch", "-qD", "claude/two")
        tries()
        self.write("collecting.yaml", "collecting: {branch: [")
        self.commit()
        tries()
        (self.root / check.NAMES).unlink()
        self.commit()
        tries()

    def test_the_count_warns_and_never_blocks(self) -> None:
        many = self.run_it("claude/one", self.main, count=11)
        self.assertEqual(many.returncode, 0, many.stderr)
        self.assertIn("::warning", many.stdout)

    def test_a_commit_that_was_not_fetched(self) -> None:
        self.assertNotEqual(self.run_it("claude/one", "0" * 40).returncode, 0)


if __name__ == "__main__":
    unittest.main()
