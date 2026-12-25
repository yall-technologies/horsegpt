#!/usr/bin/env python3
"""An event's runs come a page at a time, whole and in order, each with its division; the old lookup still answers.
Made-up rows on a scratch Postgres; the database is wiped first.
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 event_runs_test.py"""

import os
import unittest

from no_times_test import BODIES, text
from scratch import apply, build, call, seed, sql

BEFORE = (
    "20261219_records_1_registry.sql",
    "20261224_records_8_results.sql",
    "20261224_records_9_pages.sql",
)
FILE = "20261224_records_11_event_runs.sql"
RUNS = """insert into barrel_db.results (source_platform, source_event_id, event_date, class_name, division, go_round,
  place, rider_name, rider_key, horse_name, horse_key, time_sec)
select 'MOCK', 'long1', '2024-05-01', 'Open', (1 + n % 2) || 'D', '1', (1 + n / 2)::text,
  'Mock Runner' || n, 'mock runner' || n, 'Mock Mount' || n, 'mock mount' || n,
  15 + n / 1000.0 from generate_series(0, 2100) n"""
SHOW = """insert into equine_db.results (event_id, extra, place_raw, place, score, horse_name_raw, rider_name_raw)
select 42, '{"class": "Mock Class", "go_round": "2"}', n::text, n, 70 + n, 'Mock Slider' || n, 'Mock Hand' || n
from generate_series(1, 5) n"""
VIEW = "select pg_get_viewdef('barrel_db.results_money'::regclass)"


@unittest.skipUnless(os.environ.get("NAMES_DB_URL"), "needs NAMES_DB_URL (a scratch database that may be wiped)")
class EventRunsTest(unittest.TestCase):
    def setUp(self):
        sql("drop schema if exists records cascade")
        build()
        seed()
        apply()
        for file in BEFORE:
            sql(f"begin;\n{text(file)}\ncommit;")
        sql(RUNS)
        sql(SHOW)
        self.state = [sql(BODIES), sql(VIEW)]
        self.old = [call("horsegpt_event_results", "k", src, ref) for src, ref in self.events()]
        sql(f"begin;\n{text(FILE)}\ncommit;")

    @staticmethod
    def events():
        rows = sql(
            "select string_agg(distinct source_event_id, ',') from barrel_db.results where source_event_id <> 'long1'"
        )
        prca = sql("select string_agg(distinct rodeo_id, ',') from prca_db.history_results")
        equine = sql("select string_agg(distinct event_id::text, ',') from equine_db.results")
        return [
            (src, ref)
            for src, refs in (("barrel", rows), ("prca", prca), ("equine", equine))
            for ref in refs.split(",")
            if ref
        ]

    def page(self, limit, offset):
        return call("horsegpt_event_runs", "k", "barrel", "long1", limit, offset)

    def test_every_run_of_a_long_event_comes_once(self):
        runs = [r for at in range(0, 2101, 500) for r in self.page(500, at)]
        self.assertEqual((len(runs), len({r["rider"] for r in runs}), runs[0]["total"]), (2101, 2101, 2101))

    def test_each_division_has_its_own_winner(self):
        runs = [r for at in range(0, 2101, 500) for r in self.page(500, at)]
        first = [(r["class_name"], r["division"], r["go_round"], r["rider"]) for r in runs if r["place_n"] == 1]
        self.assertEqual(first, [("Open", "1D", "1", "Mock Runner0"), ("Open", "2D", "1", "Mock Runner1")])

    def test_other_events_answer_as_before(self):
        self.assertGreater(len([rows for rows in self.old if rows]), 3)
        for (src, ref), old in zip(self.events(), self.old, strict=True):
            new = (
                [{k: v for k, v in r.items() if k in old[0]} for r in call("horsegpt_event_runs", "k", src, ref, 2000)]
                if old
                else []
            )
            self.assertCountEqual(map(str, new), map(str, old), ref)
            self.assertEqual(len(call("horsegpt_event_results", "k", src, ref)), len(old))

    def test_undo_puts_back_every_function_and_the_view(self):
        sql(text(f"UNDO_{FILE}"))
        self.assertEqual([sql(BODIES), sql(VIEW)], self.state)


if __name__ == "__main__":
    unittest.main(verbosity=2)
