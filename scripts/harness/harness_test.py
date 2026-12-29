#!/usr/bin/env python3
"""The quiet runner hides no failure.
Usage: python3 scripts/harness/harness_test.py"""

import subprocess
import sys
import unittest
from pathlib import Path

import quiet

HERE = Path(__file__).resolve().parent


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


if __name__ == "__main__":
    unittest.main()
