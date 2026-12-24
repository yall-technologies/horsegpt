#!/usr/bin/env python3
"""The two faults found on the live site on Dec 24: people search too slow, and "Horse 1" with a sire still a horse.
Made-up people on a scratch Postgres; the database is wiped first.
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 live_fixes_test.py"""

import os
import time
import unittest

from scratch import HERE, ROOT, apply, build, call, one, seed, sql

SPEED = "20261224_names_12_search_speed.sql"
PAGES = "20261224_names_13_placeholder_pages.sql"
LIMIT = 3.0  # seconds: the live site's own time limit for a visitor's lookup
HIDDEN = "select string_agg(s, ' ' order by s) from horsegpt_read.ent_placeholder, unnest(slugs) s where s like 'p%'"
BODY = "select md5(string_agg(pg_get_functiondef(p::regprocedure), '')) from unnest(array[{}]) p"
SEARCH = "'public.horsegpt_entity_search(text,text,text,integer,integer)'"
RULE = (
    "'horsegpt_read.names_placeholders()', 'public.horsegpt_entity_offspring(text,text,integer)', "
    "'public.horsegpt_entity_horse(text,text)'"
)


def file(name: str) -> str:
    return (ROOT / "yalls-backend" / name).read_text()


@unittest.skipUnless(os.environ.get("NAMES_DB_URL"), "needs NAMES_DB_URL (a scratch database that may be wiped)")
class LiveFixesTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        build()
        seed()
        apply(before=SPEED)
        sql((HERE / "live_shapes.sql").read_text())

    def search(self, words):
        start = time.monotonic()
        return call("horsegpt_entity_search", "k", words), time.monotonic() - start

    def test_a_common_name_is_fast_and_answers_the_same(self):
        words = ("crowdsample", "pat1", "pat9 crowdsample", "onlyplace")
        before = [self.search(w) for w in words]
        old = sql(BODY.format(SEARCH))
        sql(file(SPEED))
        after = [self.search(w) for w in words]
        self.assertEqual([r for r, _ in after], [r for r, _ in before])
        self.assertEqual(len(after[0][0]), 40)
        self.assertLess(after[0][1], LIMIT / 10)
        self.assertGreater(before[0][1], after[0][1] * 5, "the old line should be far slower on this data")
        joined = next(r for r in after[2][0] if r["slug"] == "s9")
        self.assertEqual(joined["results"], 10)  # the joined spelling's bigger list
        sql(file(f"UNDO_{SPEED}"))
        self.assertEqual(sql(BODY.format(SEARCH)), old)

    def test_horse_1_with_a_sire_is_not_a_horse(self):
        horses = "select md5(string_agg(h::text, '' order by slug)) from horsegpt_read.ent_horse h"
        rows, old, shown = sql(horses), sql(BODY.format(RULE)), sql(HIDDEN)
        self.assertNotEqual(call("horsegpt_entity_horse", "k", "p1"), [])  # the fault
        self.assertEqual(len(call("horsegpt_entity_offspring", "k", "p7")), 2)
        for _ in range(2):  # a second run changes nothing
            sql(file(PAGES))
            self.assertEqual(sql(HIDDEN), "p1 p2 p6")
        for slug in ("p1", "p2", "p6"):
            self.assertEqual(call("horsegpt_entity_horse", "k", slug), [], slug)
        for slug in ("p3", "p4", "p5", "m07"):  # a parent, a real name, a page no barrel run fed, Colt 45
            self.assertEqual(one("horsegpt_entity_horse", "k", slug)["slug"], slug)
        self.assertEqual([h["slug"] for h in call("horsegpt_entity_search", "k", "horse 1")], [])
        for parent in ("p7", "p8"):  # no link to the hidden page, and the number agrees with the list
            self.assertEqual([k["slug"] for k in call("horsegpt_entity_offspring", "k", parent)], ["p4"])
            self.assertEqual(one("horsegpt_entity_horse", "k", parent)["offspring"], 1)
        ridden = {h["name"] for h in call("horsegpt_entity_person_horses", "k", "a01")}
        self.assertEqual(ridden, {"Colt 45", "Mock Horse Dancer"})
        self.assertEqual(sql(horses), rows, "no horse row changes")
        sql(file(f"UNDO_{PAGES}"))
        self.assertEqual((sql(BODY.format(RULE)), sql(HIDDEN)), (old, shown))


if __name__ == "__main__":
    unittest.main(verbosity=2)
