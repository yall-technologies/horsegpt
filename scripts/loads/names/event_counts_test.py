#!/usr/bin/env python3
"""An event's runs leave out practice and other sports, and agree with the riders' own numbers.
Made-up rows on a scratch Postgres; the database is wiped first.
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 event_counts_test.py"""

import os
import unittest

import run_counts_test as runs
from no_times_test import text
from scratch import call, sql

FILE = "20261225_records_22_event_counts.sql"
POLES = """insert into barrel_db.results (source_platform, source_event_id, event_date, class_name,
  rider_name, rider_key,
  horse_name, horse_key, time_sec)
  values ('SGP', 's1', '2024-05-01', 'Open Poles', 'Mock Carrier', 'mock carrier',
  'mock carry', 'mock carry', 21.5);
select records.read_class_names()"""


def counts(ref, src="barrel", key="k"):
    return {
        (r["sport"], r["counts_as"]): (r["runs"], r["class_results"])
        for r in call("horsegpt_event_counts", key, src, ref)
    }


@unittest.skipUnless(os.environ.get("NAMES_DB_URL"), "needs NAMES_DB_URL (a scratch database that may be wiped)")
class EventCountsTest(unittest.TestCase):
    def setUp(self):
        runs.RunCountsTest.setUp(self)
        sql(POLES)
        sql(f"begin;\n{text(FILE)}\ncommit;")

    def test_practice_and_poles_stand_apart(self):
        got = counts("s1")
        self.assertEqual(got.pop(("Barrel racing", None)), (5, 8))
        self.assertEqual(got, {("Poles", None): (1, 1), ("Barrel racing", "Exhibition"): (1, 1)})

    def test_the_events_add_up_to_the_riders_number(self):
        sql("select records.read_name_runs()")
        both = [counts(s)[("Barrel racing", None)] for s in ("s1", "s2")]
        rider = runs.counts("rider", "barrel", "mock carrier")["mock carrier"]
        self.assertEqual(tuple(map(sum, zip(*both, strict=True))), rider)

    def test_only_barrel_events_and_only_with_the_key(self):
        self.assertEqual(counts("s1", "prca"), {})
        with self.assertRaisesRegex(RuntimeError, "not allowed"):
            counts("s1", key="wrong")

    def test_undo(self):
        sql(text(f"UNDO_{FILE}"))
        self.assertEqual(sql("select count(*) from pg_proc where proname = 'horsegpt_event_counts'"), "0")


if __name__ == "__main__":
    unittest.main(verbosity=2)
