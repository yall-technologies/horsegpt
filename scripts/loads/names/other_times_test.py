#!/usr/bin/env python3
"""Mutton busting is not a barrel race, a judged class has no seconds, and no barrel run takes under 8 seconds.
Made-up rows on a scratch Postgres; the database is wiped first.
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 other_times_test.py"""

import json
import os
import unittest

import leftover_times_test as first
from no_times_test import BODIES, text
from scratch import call, sql

FILE = "20261225_records_25_other_times.sql"
LISTS = """select md5(concat((select string_agg(concat(id, words, rank), '' order by id) from records.class_words),
  (select string_agg(concat(key, value, note), '' order by key) from records.settings),
  (select string_agg(concat(run_uuid, middle), '' order by run_uuid) from records.low_times),
  (select string_agg(concat(row_uuid, place, time_sec, time_raw), '' order by row_uuid) from barrel_db.results)))"""
MORE = """insert into barrel_db.results (source_platform, source_event_id, source_result_id, class_name,
  rider_name, rider_key, time_sec, time_raw, place, payout)
select x->>0, x->>1, 'more' || o, x->>2, x->>3, lower(x->>3), (x->>4)::numeric, x->>4, x->>5, (x->>6)::numeric
from json_array_elements(:'rows'::json) with ordinality a(x, o)"""
ROWS = [
    ("MOCK", "low2", "8 - Mutton Bustin 1D", "Mock Sheep", 4.2, "1", 0),
    ("MOCK", "low2", "Open Texas Barrels", "Mock Texas", 9.9, "1", 0),
    ("MOCK", "low2", "Junior Figure 8 Barrels", "Mock Eight", 7.9, "1", 0),
    ("MOCK", "low2", "11 - AMA REINING", "Mock Judged", 7.0, "4", 0),
    ("MOCK", "low2", "Ranch Reining, Open", "Mock Ranch", 69.5, "1", 0),
    ("MOCK", "low2", "Split Timing Fastest Home", "Mock Part", 3.1, "1", 20),
    ("MOCK", "low2", "Barrel Race - Fun Event 9-12", "Mock Fun", 9.2, "1", 0),
    ("bpitaly", "bpit-1", "Campionato", "Mock Order", 10.001, "2", 0),
]


def shown(ref):
    rows = call("horsegpt_event_runs", "k", "barrel", ref, 500, 0)
    return {r["rider"]: (r["time_sec"] and str(r["time_sec"]), r["place"]) for r in rows}


def sport(name):
    return sql("select concat_ws('/', sport, counts) from records.class_names where printed_name = :'n'", n=name)


@unittest.skipUnless(os.environ.get("NAMES_DB_URL"), "needs NAMES_DB_URL (a scratch database that may be wiped)")
class OtherTimesTest(unittest.TestCase):
    def setUp(self):
        first.LeftoverTimesTest.setUp(self)
        sql(MORE, rows=json.dumps(ROWS))
        sql("select records.read_classes()")
        self.state = [sql(q) for q in (BODIES, first.CLASSES, LISTS)]
        sql(f"begin;\n{text(FILE)}\ncommit;")

    def test_other_sports_get_their_own_name(self):
        said = {r[2]: sport(r[2]) for r in ROWS[:7]}
        self.assertEqual(
            list(said.values()),
            [
                "Mutton busting/Run",
                "Texas barrels/Run",
                "Figure 8/Run",
                "Judged class/Run",
                "Ranch horse/Run",
                "Part of a run",
                "Fun event/Run",
            ],
        )

    def test_a_judged_class_shows_its_place_and_no_seconds(self):
        got = shown("low2")
        self.assertEqual((got["Mock Judged"], got["Mock Ranch"]), ((None, "4"), (None, "1")))
        self.assertEqual((got["Mock Sheep"], got["Mock Eight"]), (("4.2", "1"), ("7.9", "1")))

    def test_too_fast_whatever_it_paid(self):
        got = shown("low1")
        self.assertEqual(got["Mock Slow7"], (None, "5"))  # 7.731, paid
        self.assertEqual(got["Mock Slow8"], (None, "Time unclear"))  # 9.9 where the middle is 16
        self.assertEqual(got["Mock Slow13"], (None, "Time unclear"))  # 4.1 in a short class
        self.assertEqual((got["Mock Slow1"], got["Mock Slow9"]), (("16.1", "1"), ("8.1", "1")))

    def test_an_order_of_finish_is_no_time(self):
        self.assertEqual(shown("bpit-1"), {"Mock Order": (None, "2")})

    def test_points_dont_bring_a_hidden_time_back(self):
        sql("update barrel_db.results set points = 5 where rider_key in ('mock slow8', 'mock slow1')")
        points = json.loads(sql("select horsegpt_event_extra('k', 'barrel', 'low1')->'points'"))
        self.assertEqual({p["rider_key"]: p["time_sec"] for p in points}, {"mock slow8": None, "mock slow1": 16.1})

    def test_a_line_switched_off_stays_off(self):
        sql("update records.low_times set is_on = false where time_sec = 9.9")
        sql("select records.read_low_times()")
        self.assertEqual(shown("low1")["Mock Slow8"], ("9.9", None))

    def test_undo(self):
        sql(text(f"UNDO_{FILE}"))
        self.assertEqual([sql(q) for q in (BODIES, first.CLASSES, LISTS)], self.state)


if __name__ == "__main__":
    unittest.main(verbosity=2)
