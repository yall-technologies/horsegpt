#!/usr/bin/env python3
"""The quiet runner hides no failure, and the loop stops by itself and can't reach GitHub.
Usage: python3 scripts/harness/harness_test.py"""

import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import loop
import quiet

HERE = Path(__file__).resolve().parent
FAKE = """#!/bin/sh
env > "{seen}/env"; git remote > "{seen}/remote"; echo "$@" >> "{seen}/asked"
{does}
"""


class Quiet(unittest.TestCase):
    def test_trouble_is_shown_and_the_rest_counted(self) -> None:
        out = quiet.digest("\n".join(["ok"] * 500 + ["Error: broken"] + ["ok"] * 500), 5)
        self.assertEqual(out[0], "Error: broken")
        self.assertIn("last 5 of 1001 lines", out[1])
        self.assertEqual(len(out), 7)

    def test_too_much_trouble_is_counted(self) -> None:
        self.assertIn("... 60 more lines", "\n".join(quiet.digest("failed\n" * 100 + "end", 1)))

    def test_nothing_wrong_is_not_trouble(self) -> None:
        self.assertEqual(len(quiet.digest("0 errors\nno failures\nend", 1)), 2)
        self.assertEqual(quiet.digest("0 errors, 2 failed\nend", 1)[0], "0 errors, 2 failed")

    def test_a_passed_command_is_only_counted(self) -> None:
        out = quiet.digest("ok 1 - it fails well\nwarning: old\nend", 1, red=False)
        self.assertEqual(out, ["it passed; 1 lines mention an error or a warning", "end"])
        self.assertEqual(quiet.digest("ok 1 - fails\nnot ok 2 - x\nend", 1)[0], "not ok 2 - x")

    def test_the_exit_code_is_passed_on(self) -> None:
        for command, code in ((["sh", "-c", "exit 3"], 3), (["true"], 0), (["no-such-command"], 127)):
            got = subprocess.run([sys.executable, HERE / "quiet.py", "--", *command], capture_output=True)
            self.assertEqual(got.returncode, code)


class Loop(unittest.TestCase):
    def setUp(self) -> None:
        held = tempfile.TemporaryDirectory()
        self.addCleanup(held.cleanup)
        self.dir = Path(held.name)
        self.repo = self.dir / "repo"
        (self.repo / "scripts").mkdir(parents=True)
        (self.repo / "scripts/preflight.py").write_text("")
        for c in (["init", "-q"], ["config", "user.name", "t"], ["config", "user.email", "t@example.com"],
                  ["remote", "add", "origin", "https://example.com/x"], ["add", "."], ["commit", "-qm", "one"]):
            subprocess.run(["git", *c], cwd=self.repo, check=True)
        names = {f"GIT_{who}_{what}": "t" for who in ("AUTHOR", "COMMITTER") for what in ("NAME", "EMAIL")}
        for p in (mock.patch.object(loop, "ROOT", self.repo), mock.patch.dict(os.environ, names | {"A_KEY": "secret"})):
            p.start()
            self.addCleanup(p.stop)

    def go(self, does: str, tasks: str, *more: str) -> int:
        fake = self.dir / "claude"
        fake.write_text(FAKE.format(seen=self.dir, does=does))
        fake.chmod(0o755)
        file = self.dir / "tasks.yaml"
        file.write_text(tasks)
        args = ["loop", str(file), "--rounds", "3", "--minutes", "1", "--dollars", "1", "--claude", str(fake), *more]
        with mock.patch.object(sys, "argv", args), mock.patch("builtins.print"):
            return loop.main()

    ONE = "tasks: [{id: a, do: x, prove: test -f new}]"
    TWO = "tasks: [{id: a, do: x, prove: 'false'}, {id: b, do: y, prove: test -f new}]"

    def test_green_is_saved_here_and_nowhere_else(self) -> None:
        self.assertEqual(self.go("touch new", self.ONE), 0)
        self.assertTrue(loop.has_branch("a"))
        self.assertEqual((self.dir / "remote").read_text(), "")
        self.assertNotIn("secret", (self.dir / "env").read_text())
        self.assertFalse((self.repo / "new").exists())

    def test_only_a_database_on_this_machine_is_passed_on(self) -> None:
        for url, kept in (("postgresql://u:p@localhost:5432/x", True), ("postgresql://u:p@db.example.com/x", False),
                          ("postgresql://localhost@db.example.com/x", False)):
            with self.subTest(url), mock.patch.dict(os.environ, {"DATABASE_URL": url}):
                self.assertEqual("DATABASE_URL" in loop.clean_env(), kept)

    def test_red_twice_is_blocked_then_the_next(self) -> None:
        self.assertEqual(self.go("touch new", self.TWO), 1)
        self.assertFalse(loop.has_branch("a"))
        self.assertTrue(loop.has_branch("b"))

    def test_it_stops_at_its_rounds(self) -> None:
        self.go("true", "tasks: [{id: a, do: x, prove: 'true'}, {id: b, do: y, prove: 'true'}, "
                        "{id: c, do: z, prove: 'true'}]")
        self.assertEqual((self.dir / "asked").read_text().count("Do this one task"), 3)

    def test_a_red_preflight_is_red(self) -> None:
        self.assertEqual(self.go("touch new; echo 'raise SystemExit(1)' > scripts/preflight.py", self.ONE), 1)
        self.assertFalse(loop.has_branch("a"))

    def test_limits_and_bad_tasks_are_refused(self) -> None:
        for more in (("--rounds", "99"), ("--minutes", "500"), ("--dollars", "999")):
            with self.subTest(more), self.assertRaises(SystemExit), mock.patch("sys.stderr"):
                self.go("true", self.ONE, *more)
        for bad in ("tasks: [{id: a, do: x}]", "tasks: [{id: 'a/../b', do: x, prove: y}]"):
            with self.subTest(bad), self.assertRaises(SystemExit):
                self.go("true", bad)


if __name__ == "__main__":
    unittest.main()
