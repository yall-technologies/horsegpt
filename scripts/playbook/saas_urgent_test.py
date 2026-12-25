#!/usr/bin/env python3
"""Tries to use the way past an owed live look (saas_urgent.py) for something that isn't urgent, or isn't agreed.
Usage: python3 scripts/playbook/saas_urgent_test.py"""

import sys
import unittest

import yaml

from saas_screens_base import Screens
from saas_test_base import MSG

GOOD = {"kind": "security", "approval": MSG, "why": "closes a gap that can't wait for a look"}
YES = {"kind": "approval", "covers": "urgent", "ref": MSG}


def record(urgent: object = GOOD, status: str = "done", **yes) -> dict:
    return {"urgent": urgent, "steps": {"NP-5": {"status": status, "evidence": [{**YES, **yes}]}}}


class Urgent(Screens):
    def setUp(self) -> None:
        super().setUp()
        self.merged()

    def test_goes_ahead_and_the_look_stays_owed(self) -> None:
        self.assertEqual(self.told(record()), [])
        self.assertIn("unfinished: work", self.told({})[0])

    def test_a_request_that_does_not_hold_up(self) -> None:
        for bad, why in (("yes", "kind must be"), ({**GOOD, "kind": "hurry"}, "kind must be"),
                         ({**GOOD, "why": "." * 40}, "real words"),
                         ({**GOOD, "why": "now now now now now"}, "real words"),
                         ({**GOOD, "approval": "kinnon said so"}, "holds Kinnon's yes")):
            with self.subTest(why):
                told = self.told(record(bad))
                self.assertIn(why, told[0])
                self.assertIn("unfinished: work", told[1])

    def test_a_yes_that_does_not_count(self) -> None:
        for bad in (record(status="open"), record(covers=None), record(ref="cmsg_other"), {"urgent": GOOD}):
            self.assertIn("holds Kinnon's yes", self.told(bad)[0])

    def test_a_database_run_changes_the_database(self) -> None:
        run = record({**GOOD, "kind": "database"})
        self.assertIn("not a database run", self.told(run)[0])
        self.commit("web/supabase/migrations/1_a.sql", "-- only a note")
        self.assertIn("not a database run", self.told(run)[0])
        self.commit("web/supabase/migrations/1_a.sql", "select 1;")
        self.assertEqual(self.told(run), [])

    def test_only_one_change_goes_ahead_of_the_same_look(self) -> None:
        self.commit(".blueprint/proof/mini-app/first.yaml", yaml.safe_dump(record()))
        self.git("checkout", "-q", "main")
        self.git("merge", "-q", "--no-ff", "-m", "x", "next")
        self.git("checkout", "-qB", "second")
        self.commit("b.txt", "second")
        self.assertIn("already went ahead", self.told(record())[0])
        self.looked()
        self.assertEqual(self.told(record()), [])

    def test_does_not_skip_its_own_pictures(self) -> None:
        self.git("checkout", "-qB", "third", "main")
        self.commit("web/app/(app)/wallet/page.tsx", "changed once more")
        self.assertIn("no pictures of them", self.told(record())[0])


if __name__ == "__main__":
    unittest.main(argv=sys.argv[:1])
