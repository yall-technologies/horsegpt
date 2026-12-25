#!/usr/bin/env python3
"""A bull riding score from a barrel site is a score, not seconds; a barrel time stays a time.
Made-up rows on a scratch Postgres; the database is wiped first.
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 scored_sports_test.py"""

import json
import os
import unittest

import no_time_word_test as word
import scratched_test as out
import show_sport_test as sport
from no_times_test import BODIES, text
from scratch import call, sql

FILE = "20261225_records_32_scored_sports.sql"
ROWS = [
    ("bull1", "Mock Weekend", "Sr Bull Riding 1D", "Mock Bullrider", 78, 10),
    ("bull1", "Mock Weekend", "Sr Bull Riding NT", "Mock Bullrider", 0, 0),
    ("bull1", "Mock Weekend", sport.OPEN, "Mock Bullrider", 15.5, 10),
]


@unittest.skipUnless(os.environ.get("NAMES_DB_URL"), "needs NAMES_DB_URL (a scratch database that may be wiped)")
class ScoredSportsTest(unittest.TestCase):
    def setUp(self):
        sport.ShowSportTest.setUp(self)
        sql(sport.ADD, rows=json.dumps(ROWS))
        sql("select records.read_class_names()")
        for file in (out.FILE, word.FILE):
            sql(f"begin;\n{text(file)}\ncommit;")
        self.state = [sql(BODIES), sql(sport.RECORDS), sport.said()]
        sql(f"begin;\n{text(FILE)}\ncommit;")

    def test_on_the_show_page_and_the_riders_page(self):
        for rows in (
            call("horsegpt_event_runs", "k", "barrel", "bull1", 500, 0),
            call("horsegpt_results_for", "k", "rider", "barrel", "mock bullrider", 50, 0),
        ):
            got = {r["class_name"]: (r["time_sec"], r["score"]) for r in rows}
            self.assertEqual(
                got, {"Sr Bull Riding 1D": (None, 78), "Sr Bull Riding NT": (None, None), sport.OPEN: (15.5, None)}
            )

    def test_undo(self):
        sql(text(f"UNDO_{FILE}"))
        self.assertEqual([sql(BODIES), sql(sport.RECORDS), sport.said()], self.state)


if __name__ == "__main__":
    unittest.main(verbosity=2)
