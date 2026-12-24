#!/usr/bin/env python3
"""Close spellings of horse and person names, with made-up names on a scratch Postgres; the database is wiped first.
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 spelling_test.py"""

import os
import unittest

from scratch import ROOT, build, functions, sql

CHANGE = ROOT / "yalls-backend/20261224_search_spelling.sql"
UNDO = ROOT / "yalls-backend/UNDO_20261224_search_spelling.sql"
NAMES = """
create extension if not exists pg_trgm schema public;
insert into horsegpt_read.ent_horse (slug, name, name_norm, results)
select md5(n), n, horsegpt_read.ent_norm(n), r
from (values ('Copper Lantern', 40), ('Firewater Sample', 90), ('Fire Sample', 900)) x(n, r);
insert into horsegpt_read.ent_person (slug, name, name_norm, results)
select md5(n), n, horsegpt_read.ent_norm(n), r from (values ('Hollis Bramwell', 5), ('Hollis Bramble', 700)) x(n, r);
"""


def tries(typed: str, closeness: str = "0.3", key: str = "admin") -> list[str]:
    """What the site would search for next, best first."""
    ask = "select unnest(public.horsegpt_spelling(:'k', :'q', :'c'::real))"
    return sql(ask, k=key, q=typed, c=closeness).splitlines()


@unittest.skipUnless(os.environ.get("NAMES_DB_URL"), "needs NAMES_DB_URL (a scratch database that may be wiped)")
class SpellingTest(unittest.TestCase):
    def setUp(self):
        build()
        self.before = functions()
        sql(NAMES)
        sql(CHANGE.read_text())

    def test_the_right_name_comes_first(self):
        for typed, name in {
            "Coper Lantren": "copper lantern",
            "firewatersample": "firewater sample",
            "fire water sample": "firewater sample",
            "Hollis Bramwel": "hollis bramwell",
        }.items():
            with self.subTest(typed):
                self.assertEqual(tries(typed)[0], name)

    def test_nothing_close_gives_nothing(self):
        for typed in ("zzqx vvkj", "co", "   "):
            with self.subTest(typed):
                self.assertEqual(tries(typed), [])

    def test_never_suggests_the_typed_words_and_never_more_than_three(self):
        found = tries("Fire Sample")
        self.assertNotIn("fire sample", found)
        self.assertLessEqual(len(found), 3)

    def test_a_stricter_setting_drops_loose_matches(self):
        self.assertTrue(tries("Coper Lantren"))
        self.assertEqual(tries("Coper Lantren", "0.9"), [])

    def test_the_key_is_needed(self):
        with self.assertRaisesRegex(RuntimeError, "not allowed"):
            tries("Coper Lantren", key="wrong")

    def test_visitors_cannot_reach_the_inner_function(self):
        with self.assertRaisesRegex(RuntimeError, "permission denied"):
            sql("set role anon; select horsegpt_read.spelling_fix('x', '{}', 0.3)")

    def test_undo_leaves_everything_as_it_was(self):
        sql(UNDO.read_text())
        self.assertEqual(functions(), self.before)
        left = sql("select count(*) from pg_proc where proname in ('horsegpt_spelling', 'spelling_fix')")
        self.assertEqual(left, "0")


if __name__ == "__main__":
    unittest.main()
