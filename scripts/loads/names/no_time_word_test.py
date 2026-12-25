#!/usr/bin/env python3
"""A run without a time says so on every page, and stays a run.
Made-up rows on a scratch Postgres; the database is wiped first.
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 no_time_word_test.py"""

import json
import os
import unittest

import scratched_test as out
import show_sport_test as sport
from no_times_test import BODIES, text
from scratch import call, sql

FILE = "20261225_records_30_no_time.sql"
ROWS = [
    ("Mock Out One", "NT", 15.4, None),
    ("Mock Out Two", " n/t", None, "0"),
    ("Mock Out Three", "DQ", None, None),
    ("Mock Out Four", "BP", None, None),
    ("Mock Out Five", "NT", 16.2, "3"),
    ("Mock Out Six", "SCR", None, None),
    ("Mock Out Seven", "N/T", 17.1, "99"),
    ("Mock Out Eight", "2D", 17.3, "99"),
    ("Mock Out One", "2D", 15.9, None),
]
SAYS = {
    "One": ["No time", "None"],
    "Two": ["No time"],
    "Three": ["DQ"],
    "Four": ["No time"],
    "Five": ["3"],
    "Six": ["Out"],
    "Seven": ["No time"],
    "Eight": ["99"],
}


@unittest.skipUnless(os.environ.get("NAMES_DB_URL"), "needs NAMES_DB_URL (a scratch database that may be wiped)")
class NoTimeWordTest(unittest.TestCase):
    def setUp(self):
        sport.ShowSportTest.setUp(self)
        sql(out.ADD, rows=json.dumps(ROWS))
        sql("select horsegpt_read.count_events(array['out1'])")
        sql(f"begin;\n{text(out.FILE)}\ncommit;")
        self.state, self.counts = [sql(BODIES), sql(sport.RECORDS), sport.said()], self.counted()
        sql(f"begin;\n{text(FILE)}\ncommit;")

    def counted(self):
        return [call("horsegpt_event_counts", "k", "barrel", "out1"), out.runs("horse", "mock outer")]

    def test_the_show_page_says_so(self):
        got = {}
        for r in call("horsegpt_event_runs", "k", "barrel", "out1", 500, 0):
            got.setdefault(r["rider"][9:], []).append(str(r["place"]))
        self.assertEqual({k: sorted(v) for k, v in got.items()}, SAYS)

    def test_and_the_riders_page_and_it_stays_a_run(self):
        lines = call("horsegpt_results_for", "k", "rider", "barrel", "mock out one", 50, 0)
        self.assertEqual(sorted(str(r["place"]) for r in lines), SAYS["One"])
        self.assertEqual(self.counted(), self.counts)

    def test_undo(self):
        sql(text(f"UNDO_{FILE}"))
        self.assertEqual([sql(BODIES), sql(sport.RECORDS), sport.said()], self.state)


if __name__ == "__main__":
    unittest.main(verbosity=2)
