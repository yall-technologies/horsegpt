#!/usr/bin/env python3
"""A tipped barrel counts in the time, a no-time code is no time, and the class one column off reads as its sheet does.
Made-up rows on a scratch Postgres; the database is wiped first.
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 arena_377_test.py"""

import json
import os
import re
import unittest

import leftover_times_test as first
import other_times_test as other
from no_times_test import text
from scratch import sql

FILE = "20261225_records_26_arena_377.sql"
NUMBERS = "20261225_records_23_show_numbers.sql"
SHOW = "377-jackpot-2022-12-31"
SIDE = "HighStakes Sidepot"
MORE = """insert into barrel_db.results (source_platform, source_event_id, source_result_id, class_name,
  rider_name, rider_key, time_sec, time_raw, place, payout, draw_order)
select 'google_sheets', x->>0, 'arena' || o, x->>1, x->>2, lower(x->>2), (x->>3)::numeric, x->>4, x->>5,
  (x->>6)::numeric, x->>7
from json_array_elements(:'rows'::json) with ordinality a(x, o)"""
# show, class, rider, time, run time, place, pay, draw
ROWS = [
    (SHOW, "Open 4D", "Mock Clean", 16.1, "16.1", None, None, "1"),
    (SHOW, "Open 4D", "Mock Tipped", 15.824, "20.824", None, None, "2"),
    (SHOW, "Open 4D", "Mock Out", 16.932, "116.932", None, None, "3"),
    (SHOW, "Open 4D", "Mock Code", 917.544, "922.544", None, None, "4"),
    (SHOW, "Open 4D", "Mock Paid", 16.5, "21.5", "1", 90, "5"),
    (SHOW, SIDE, "Mock First", 1, "1.000", "15.239", 15.24, "246"),
    (SHOW, SIDE, "Mock Fourth", None, None, "16.348", 16.35, "156"),
    (SHOW, SIDE, "Mock Side Tip", 1, "5.000", "15.824", 20.82, "327"),
    (SHOW, SIDE, "Mock Two Tips", 10, "10.000", "16.573", 26.57, "130"),
]
STATE = """select json_object_agg(rider_name, json_build_array(time_sec, division, place, payout) order by rider_name)
from barrel_db.results where source_platform = 'google_sheets'"""


def told():
    return {k: tuple(v) for k, v in json.loads(sql(STATE)).items()}


@unittest.skipUnless(os.environ.get("NAMES_DB_URL"), "needs NAMES_DB_URL (a scratch database that may be wiped)")
class Arena377Test(unittest.TestCase):
    def setUp(self):
        other.OtherTimesTest.setUp(self)
        sql(re.search(r"create function horsegpt_read\.count_events.*?\$f\$;", text(NUMBERS), re.S).group())
        sql(MORE, rows=json.dumps(ROWS))
        sql("select records.read_classes()")
        self.before = [sql(q) for q in (other.BODIES, first.CLASSES, other.LISTS, STATE)]
        sql(f"begin;\n{text(FILE)}\ncommit;")

    def test_the_time_that_counts_has_the_penalty_in_it(self):
        got = told()
        self.assertEqual((got["Mock Tipped"][0], got["Mock Clean"][0]), (20.824, 16.1))
        self.assertEqual((got["Mock Paid"][0], got["Mock Code"][0]), (16.5, 917.544))
        shown = other.shown(SHOW)
        self.assertEqual((shown["Mock Out"][0], shown["Mock Code"][0]), (None, None))
        self.assertEqual(shown["Mock Tipped"][0], "20.824")

    def test_the_class_one_column_off(self):
        got = told()
        self.assertEqual(got["Mock First"], (15.239, "1D", "1", 1599))
        self.assertEqual(got["Mock Fourth"], (16.348, "3D", "4", 148))
        self.assertEqual(got["Mock Side Tip"], (20.824, None, None, None))
        self.assertEqual(got["Mock Two Tips"], (26.573, None, None, None))

    def test_none_of_them_is_a_misfired_timer(self):
        low = "select count(*) from records.low_times l join barrel_db.results r on r.row_uuid = l.run_uuid"
        self.assertEqual(sql(f"{low} where r.source_platform = 'google_sheets'"), "0")

    def test_undo(self):
        sql(text(f"UNDO_{FILE}"))
        after = [sql(q) for q in (other.BODIES, first.CLASSES, other.LISTS, STATE)]
        self.assertEqual(after, self.before)


if __name__ == "__main__":
    unittest.main(verbosity=2)
