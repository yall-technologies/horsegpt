#!/usr/bin/env python3
"""What an admin's "same person" does when the pages belong to bigger groups, and what a claim sees through a join.
Made-up people on a scratch Postgres; the database is wiped first.
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 decisions_test.py"""

import json
import os
import unittest

from names_test import HELD, RUN, joined
from scratch import HERE, UNDO_CLAIMS, apply, build, call, functions, one, seed, sql

SAME = "select public.horsegpt_entity_maybe_same_decide('admin', 'person', 'q03', 'z01', 'same', 'tester')"
HORSE = """insert into horsegpt_read.ent_horse_person values ('mq5', 'q03', 'owner', 1, null, null)"""
GROUP = {"q00", "q01", "q02", "q03"}


@unittest.skipUnless(os.environ.get("NAMES_DB_URL"), "needs NAMES_DB_URL (a scratch database that may be wiped)")
class DecisionsTest(unittest.TestCase):
    def setUp(self):
        build()
        self.before = functions()
        seed()
        apply()
        sql((HERE / "groups.sql").read_text())

    def held(self):
        return sql(HELD, a="q03", b="z01")

    def together(self, slugs):
        """The main page each of these people ends up on."""
        now = joined()
        return {now.get(s, s) for s in slugs}

    def test_a_decision_brings_both_groups_together(self):
        sql(SAME)
        self.assertEqual(self.together({"q03", "z01"}), {next(iter(self.together({"q03"})))})
        sql(RUN)
        self.assertEqual(self.together(GROUP | {"z01", "y01"}), {"q00"})
        self.assertEqual(self.held(), "")
        by_hand = next(r for r in call("horsegpt_entity_names", "k", "q00") if r["slug"] == "z01")
        self.assertEqual(by_hand["reason"], "Picked by hand")
        again = json.loads(sql(RUN))["join"]
        self.assertEqual((again["changed"], again["dropped"]), (0, 0))

    def test_a_decision_works_after_the_groups_exist(self):
        sql(RUN)
        self.assertEqual((self.together(GROUP), self.together({"z01", "y01"})), ({"q00"}, {"z01"}))
        sql(SAME)
        sql(RUN)
        self.assertEqual(self.together(GROUP | {"z01", "y01"}), {"q00"})

    def test_a_clash_keeps_them_apart_and_says_why(self):
        sql("insert into horsegpt_read.ent_maybe_same values ('person', 'q00', 'z01', 'test', 0.5, 'different')")
        sql(SAME)
        sql(RUN)
        self.assertEqual(self.together(GROUP), {"q00"})
        self.assertNotIn("q00", self.together({"z01"}))
        self.assertIn("clashes", self.held())
        pair = next(p for p in call("horsegpt_entity_pairs", "admin", "person", "same") if p["slug_b"] == "z01")
        self.assertIn("clashes", pair["held_back"])

    def claim(self, kind, slug, phone="", mine="{}", email=""):
        got = one("horsegpt_entity_claim_check", "k", kind, slug, phone, email, mine)
        return got["phone_matched"], got["email_matched"], got["record_role"]

    def test_a_claim_sees_the_joined_names(self):
        sql(HORSE)
        self.assertEqual(self.claim("person", "q00", "555-010-0123"), (False, False, None))  # not joined yet
        self.assertEqual(self.claim("horse", "mq5", mine="{q00}"), (False, False, None))
        sql(RUN)
        self.assertEqual(self.claim("person", "q00", "555-010-0123"), (True, False, None))
        self.assertEqual(self.claim("person", "q00", email="Q@example.test"), (False, True, None))
        self.assertEqual(self.claim("horse", "mq5", mine="{q00}"), (False, False, "owner"))
        self.assertEqual(self.claim("horse", "mq5", mine="{z01}"), (False, False, None))  # someone else
        self.assertEqual(self.claim("person", "z01", "555-010-0123"), (False, False, None))
        # a contact in another state than the name it is under still doesn't count
        self.assertEqual(self.claim("person", "q00", "555-010-0999"), (False, False, None))
        self.assertEqual(call("horsegpt_entity_claim_check", "k", "person", "nobody", "", "", "{}"), [])

    def test_undo_of_the_claim_check(self):
        name = "horsegpt_entity_claim_check"
        self.assertNotEqual(functions()[name], self.before[name])
        sql(UNDO_CLAIMS.read_text())
        self.assertEqual(functions()[name], self.before[name])


if __name__ == "__main__":
    unittest.main(verbosity=2)
