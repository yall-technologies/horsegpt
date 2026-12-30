#!/usr/bin/env python3
"""A dead end that was wired can't come back unnoticed, whichever way it was taken off the list.
Usage: python3 scripts/deadends/growth_test.py"""

import contextlib
import io
import sys
import unittest

import check  # first: files.py, which it reads, adds the folder that holds the next one
from own_files_base import OwnFiles

KIND, ONE, TWO = "file-no-screen", "web/one.tsx", "web/two.tsx"


class Growth(OwnFiles):
    def setUp(self) -> None:
        super().setUp()
        self.swap(check, ROOT=self.root, WEB=self.web, LEDGER=self.root / ".blueprint/dead-ends.yaml")
        self.swap(sys, argv=["check.py", "--base", "main"])

    def ledger(self, *items: str) -> None:
        rows = "".join(f'    - "{i}"\n' for i in items)
        self.write(".blueprint/dead-ends.yaml", f"ceiling: {len(items)}\nexternal:\nknown:\n  {KIND}:\n{rows}")

    def merged(self) -> None:
        self.commit()
        self.git("checkout", "-qB", "work")

    def run_check(self, *dead: str) -> tuple[int, str]:
        self.swap(check, scan=lambda _external: {KIND: list(dead)})
        with contextlib.redirect_stdout(io.StringIO()) as said:
            code = check.main()
        return code, said.getvalue()

    def test_one_an_app_wired_cannot_come_back(self) -> None:
        self.ledger(ONE, TWO)
        self.app("barn", deadEndsWired=[f"{KIND}: {TWO}"])
        self.assertEqual(self.run_check(ONE)[0], 0)
        self.merged()
        self.assertEqual(self.run_check(ONE)[0], 0)
        for gone in ("the line", "the whole app"):
            with self.subTest(gone):
                self.app("barn")
                if gone == "the whole app":
                    (self.web / "src/apps/barn/manifest.json").unlink()
                code, said = self.run_check(ONE, TWO)
                self.assertEqual(code, 1)
                self.assertIn("LEDGER GREW (DE-2, needs the owner's yes as growth_approval: <link>)"
                              f": {KIND}: {TWO}", said)
                self.assertIn("ceiling went up from 1 to 2", said)

    def test_one_taken_off_the_ledger_cannot_come_back(self) -> None:
        self.ledger(ONE)
        self.merged()
        self.ledger(ONE, TWO)
        code, said = self.run_check(ONE, TWO)
        self.assertEqual((code, "LEDGER GREW" in said), (1, True))

    def test_the_two_ways_to_take_one_off_count_the_same(self) -> None:
        self.ledger(ONE, TWO)
        self.app("barn", deadEndsWired=[f"{KIND}: {TWO}"])
        self.merged()
        self.app("barn")
        self.ledger(ONE)
        self.assertEqual(self.run_check(ONE)[0], 0)

    def test_one_an_app_calls_wired_has_to_be(self) -> None:
        self.ledger(ONE, TWO)
        self.app("barn", deadEndsWired=[f"{KIND}: {TWO}"])
        self.merged()
        self.assertEqual(self.run_check(ONE, TWO)[0], 1)


if __name__ == "__main__":
    unittest.main()
