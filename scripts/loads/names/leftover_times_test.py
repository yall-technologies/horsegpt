#!/usr/bin/env python3
"""A timer that misfired is no fastest time; a short pattern, a paid run and a placed run keep their seconds.
A name no run stands under is not offered in search. Made-up rows on a scratch Postgres; the database is wiped first.
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 leftover_times_test.py"""

import json
import os
import unittest

import nightly_classes_test as nightly
from class_kinds_test import VIEW
from no_times_test import BODIES, text
from scratch import call, sql

FILE = "20261225_records_19_leftovers.sql"
CLASSES = "select md5(pg_get_functiondef('records.read_classes()'::regprocedure))"
# class, time, place, pay: the seconds and the place word the page should show
RUNS = [
    ("Open", 16.1, "1", 50, "16.1", "1"),
    ("Open", 16.2, "2", 0, "16.2", "2"),
    ("Open", 16.3, None, 0, "16.3", None),
    ("Open", 16.4, None, 0, "16.4", None),
    ("Open", 2.504, None, 0, None, "Time unclear"),
    ("Open", 2.604, "0", None, None, "Time unclear"),
    ("Open", 7.731, "5", 1141, "7.731", "5"),
    ("Open", 9.9, None, None, "9.9", None),
    ("Short", 8.1, "1", 0, "8.1", "1"),
    ("Short", 8.2, None, 0, "8.2", None),
    ("Short", 8.3, None, 0, "8.3", None),
    ("Short", 8.4, None, 0, "8.4", None),
    ("Short", 4.1, None, 0, "4.1", None),
    ("Tiny", 16.5, "1", 0, "16.5", "1"),
    ("Tiny", 3.1, None, 0, "3.1", None),
]
ADD = """insert into barrel_db.results (source_platform, source_event_id, source_result_id, event_date, class_name,
  rider_name, rider_key, time_sec, place, payout)
select 'MOCK', 'low1', 'low' || o, '2024-05-01', x->>0, 'Mock Slow' || o, 'mock slow' || o, (x->>1)::numeric,
  x->>2, (x->>3)::numeric from json_array_elements(:'rows'::json) with ordinality a(x, o)"""
NAMES = """insert into barrel_db.riders (rider_key, rider_name, results) values
  ('mock left 14320 000', '-- Mock Left - 14.320 - $0.00', 0), ('mock left', 'Mock Left', 4),
  ('mock left b', 'Mock Left B', 0);
insert into barrel_db.results (rider_key, rider_name, dup_reason) values ('mock left b', 'Mock Left B', 'copy');
insert into equine_db.people (id, display_name, name_norm) values (901, 'Mock Left Class', 'mock left class'),
  (902, 'Mock Left Owner', 'mock left owner'), (903, 'Mock Left Both', 'mock left both');
insert into equine_db.results (rider_id, status) values (901, 'rejected'), (903, 'rejected'), (903, 'ok')"""


@unittest.skipUnless(os.environ.get("NAMES_DB_URL"), "needs NAMES_DB_URL (a scratch database that may be wiped)")
class LeftoverTimesTest(unittest.TestCase):
    def setUp(self):
        nightly.NightlyClassesTest.setUp(self)
        sql("alter table equine_db.people add column if not exists status equine_db.st default 'ok'")
        sql("alter table equine_db.horses add column if not exists status equine_db.st default 'ok'")
        sql(ADD, rows=json.dumps(RUNS))
        self.state = [sql(q) for q in (BODIES, VIEW, CLASSES)]
        sql(f"begin;\n{text(FILE)}\ncommit;")

    def shown(self):
        rows = call("horsegpt_event_runs", "k", "barrel", "low1", 500, 0)
        return {r["rider"]: (r["time_sec"] and str(r["time_sec"]), r["place"]) for r in rows}

    def test_only_a_misfire_loses_its_seconds(self):
        self.assertEqual(self.shown(), {f"Mock Slow{i}": r[4:] for i, r in enumerate(RUNS, 1)})

    def test_one_run_can_be_put_back_and_stays_back(self):
        sql("update records.low_times set is_on = false where time_sec = 2.504")
        sql("select records.read_classes()")
        self.assertEqual(self.shown()["Mock Slow5"], ("2.504", None))
        self.assertEqual(sql("select count(*) from records.low_times"), "2")

    def test_search_offers_only_names_with_runs(self):
        sql(NAMES)
        found = {r["name"]: r["results"] for r in call("horsegpt_results_find", "k", "mock left")}
        self.assertEqual(found, {"Mock Left": 4, "Mock Left B": 0, "Mock Left Owner": 0, "Mock Left Both": 1})

    def test_undo(self):
        sql(text(f"UNDO_{FILE}"))
        self.assertEqual([sql(q) for q in (BODIES, VIEW, CLASSES)], self.state)


if __name__ == "__main__":
    unittest.main(verbosity=2)
