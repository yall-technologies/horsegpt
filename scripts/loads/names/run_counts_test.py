#!/usr/bin/env python3
"""One run in three classes is one run and three class results; practice counts in neither; the undo works.
Made-up rows on a scratch Postgres; the database is wiped first.
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 run_counts_test.py"""

import json
import os
import unittest

import leftover_times_test as leftovers
from no_times_test import BODIES, text
from scratch import call, sql

FILE = "20261225_records_20_runs.sql"
# show, class, horse, time, pay
RUNS = [
    ("s1", "Open", "mock carry", 16.123, 100),  # one run in three classes
    ("s1", "Youth", "mock carry", 16.123, 50),
    ("s1", "Senior", "mock carry", 16.123, 0),
    ("s1", "Senior", "mock carry", 16.123, 0),  # the same line printed twice
    ("s1", "Open", "mock carry", 16.124, 0),  # another run
    ("s1", "Open", "mock other", 16.123, 0),  # another horse
    ("s2", "Open", "mock carry", 16.123, 0),  # another show
    ("s1", "Open", "mock carry", 99.999, 0),  # no-times can't be matched
    ("s1", "Youth", "mock carry", 99.999, 0),
    ("s1", "Exhibitions", "mock carry", 17.0, 0),  # practice
]
ADD = """insert into barrel_db.results (source_platform, source_event_id, event_date, class_name, rider_name, rider_key,
  horse_name, horse_key, time_sec, payout)
select 'SGP', x->>0, '2024-05-01', x->>1, 'Mock Carrier', 'mock carrier', x->>2, x->>2, (x->>3)::numeric,
  (x->>4)::numeric from json_array_elements(:'rows'::json) x;
insert into horsegpt_read.ent_person (slug, name, name_norm, results, sources)
  values ('aaaaaaaaaaaa', 'Mock Carrier', 'mock carrier', 9, '{"barrel": ["mock carrier", "mock nobody"]}');
insert into horsegpt_read.ent_horse (slug, name, name_norm, results, sources)
  values ('bbbbbbbbbbbb', 'Mock Carry', 'mock carry', 8, '{"barrel": ["mock carry"]}')"""


def counts(kind, src, *refs):
    return {
        r["ref"]: (r["runs"], r["class_results"])
        for r in call("horsegpt_run_counts", "k", kind, src, "{" + ",".join(refs) + "}")
    }


@unittest.skipUnless(os.environ.get("NAMES_DB_URL"), "needs NAMES_DB_URL (a scratch database that may be wiped)")
class RunCountsTest(unittest.TestCase):
    def setUp(self):
        leftovers.LeftoverTimesTest.setUp(self)
        sql(ADD, rows=json.dumps(RUNS))
        sql("select records.read_class_names()")
        self.state = [sql(q) for q in (BODIES, leftovers.CLASSES)]
        sql(f"begin;\n{text(FILE)}\ncommit;")

    def test_runs_and_class_results(self):
        self.assertEqual(counts("rider", "barrel", "mock carrier", "nobody"), {"mock carrier": (6, 9)})
        self.assertEqual(
            counts("horse", "barrel", "mock carry", "mock other"), {"mock carry": (5, 8), "mock other": (1, 1)}
        )

    def test_a_page_answers_with_its_names(self):
        self.assertEqual(counts("rider", "page", "aaaaaaaaaaaa"), {"aaaaaaaaaaaa": (6, 9)})
        self.assertEqual(counts("horse", "page", "bbbbbbbbbbbb"), {"bbbbbbbbbbbb": (5, 8)})

    def test_money_adds_up_from_every_class(self):
        self.assertEqual(sql("select money from records.name_runs where name_key = 'mock carrier'"), "150")

    def test_the_nightly_job_counts_again(self):
        sql("delete from records.name_runs")
        sql("select records.read_classes()")
        self.assertEqual(counts("rider", "barrel", "mock carrier"), {"mock carrier": (6, 9)})
        with self.assertRaisesRegex(RuntimeError, "not allowed"):
            call("horsegpt_run_counts", "wrong", "rider", "barrel", "{mock carrier}")

    def test_undo(self):
        sql(text(f"UNDO_{FILE}"))
        self.assertEqual([sql(q) for q in (BODIES, leftovers.CLASSES)], self.state)
        sql(text(f"UNDO_{leftovers.FILE}"))


if __name__ == "__main__":
    unittest.main(verbosity=2)
