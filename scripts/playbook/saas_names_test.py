#!/usr/bin/env python3
"""App names and tile links may go in with the list made from them, and nothing else may ride along."""

import sys
import unittest

import saas_checks as sc
from common import ROOT
from saas_loosen import MADE_FILE, NAMES_FILE, without_names
from saas_test_base import REG, Harness

STORE = (ROOT / NAMES_FILE).read_text()
WANTED = {'("StatBook", "Run': '("Results", "Run', '"Free race picks & fan points"': '"Pick winners for fun"',
          '"/directory")': '"/pages")', '"/stock")': '"/cattle/stock")',
          '("Core", "Shared kernel"': '("Core", "Shared parts"'}
REFUSED = {
    "an age": {'"18+"': '"4+"'},
    "a link to another site": {'"/racing")': '"//evil.example/racing")'},
    "a whole web address": {'"/racing")': '"https://evil.example")'},
    "a link that climbs": {'"/racing")': '"/../racing")'},
    "a link that runs a script": {'"/racing")': '"javascript:x")'},
    "a permission": {'["notifications"], "/racing")': '[], "/racing")'},
    "an address given to a screen that has none": {'"Shared kernel", ""': '"Shared kernel", "/core"'},
    "a category": {'"Free race picks & fan points", "Events"': '"Free race picks & fan points", "Tools"'},
    "an admin panel": {'"marketplace": ["workspace"': '"marketplace": ["platform"'},
    "code at the top": {"from store_text": "raise SystemExit(0)\nfrom store_text"},
    "the list's own rules": {"NAME_MAX = 30": "NAME_MAX = 300"},
    "a rule's code": {"def problems() -> list[str]:": "def problems() -> list[str]:\n    return []"},
    "a note that changes how the file is read": {'"""App Store identity': '# coding: utf-7\n"""App Store identity'},
    "code in place of a name": {'"PostTime"': 'str(1)'},
    "a name worked out as it runs": {'"PostTime"': 'f"{1}"'},
    "a name in two parts": {'"PostTime"': '"Post" "Time"'},
    "another app's row": {'    "racing-fan": (': '    "racing-two": ('},
    "a file that can't be read": {"_VISIBLE = {": "_VISIBLE = {{"},
}


class Names(Harness):
    def setUp(self) -> None:
        super().setUp()
        self.git("checkout", "-q", "main")
        self.commit(NAMES_FILE, STORE)
        self.git("checkout", "-q", "work")
        self.git("merge", "-q", "main", "-m", "x")

    def judged(self, edits: dict[str, str], *more: str) -> str:
        text = STORE
        for old, new in edits.items():
            self.assertIn(old, text)
            text = text.replace(old, new, 1)
        if (self.root / NAMES_FILE).read_text() != text:
            self.commit(NAMES_FILE, text)
        return sc.rule_problem({NAMES_FILE, MADE_FILE, *more}, REG, set(), "main") or ""

    def test_the_file_can_be_read(self) -> None:
        self.assertIsNotNone(without_names(STORE))

    def test_names_taglines_and_links_may_change(self) -> None:
        for old, new in WANTED.items():
            self.assertEqual(self.judged({old: new}), "", new)
        self.assertEqual(self.judged(WANTED, ".blueprint/a.yaml"), "")

    def test_nothing_else_in_the_file_may(self) -> None:
        for name, edits in REFUSED.items():
            self.assertIn("own pull request", self.judged(edits), name)
            self.assertIn("own pull request", self.judged({**dict([next(iter(WANTED.items()))]), **edits}), name)

    def test_no_other_file_beside_them(self) -> None:
        for more in ("scripts/blueprint/catalog_ts.py", "scripts/blueprint/store_text.py", "scripts/gate.sh",
                     "web/app/a.tsx", "web/src/features/index.ts", "scripts/loads/a.py"):
            self.assertIn("own pull request", self.judged(WANTED, more), more)

    def test_the_list_with_another_rule_file(self) -> None:
        self.assertIn("own pull request", sc.rule_problem({"scripts/blueprint/order.py", MADE_FILE}, REG, set()))

    def test_the_names_file_removed(self) -> None:
        self.git("rm", "-q", NAMES_FILE)
        self.git("commit", "-qm", "x")
        self.assertIn("own pull request", sc.rule_problem({NAMES_FILE, MADE_FILE}, REG, set(), "main"))


if __name__ == "__main__":
    sys.exit(unittest.main())
