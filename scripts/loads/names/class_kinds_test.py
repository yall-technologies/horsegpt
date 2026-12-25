#!/usr/bin/env python3
"""Poles are poles; practice runs and running orders are labelled and never counted as races; the undo works.
Made-up rows on a scratch Postgres; the database is wiped first.
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 class_kinds_test.py"""

import json
import os
import unittest

from new_runs_test import LISTS
from no_times_test import BODIES, text
from scratch import apply, build, call, seed, sql

BEFORE = (
    "20261219_records_1_registry.sql",
    "20261224_records_8_results.sql",
    "20261224_records_9_pages.sql",
    "20261224_records_10_new_runs.sql",
    "20261224_records_11_event_runs.sql",
    "20261224_records_12_lines.sql",
)
FILE = "20261224_records_13_kinds.sql"
RACE = (None, None)
# source, class, pay: sport and what it counts as
CLASSES = [
    ("SaddleBook", "101 - 2D Peewee Pole Bending 1D", 5, ("Poles", None)),
    ("SaddleBook", "14 - Youth Barrels, Ages 10-13 (Sponsored by-Mock Roping)", 5, RACE),
    ("SaddleBook", "05 - Peewee Goat Tail Untying (Sponsored by-Mock)", None, ("Goat tying", None)),
    ("SaddleBook", "9 - Sr Girls Team Roping (Sun) 1D", 5, ("Team roping", None)),
    ("IBRA", "Barrel/Pole/Flag Race", None, RACE),
    ("wpra.com", "Sunday Open Arena Race (Barrels)", 5, RACE),
    ("SGP", "Barrel Race - Early Exhibitions Fri", None, (None, "Exhibition")),
    ("SGP", "Barrel Race - After Exibitions (running order only)", None, (None, "Running order")),
    ("SGP", "Barrel Race - Warm Up Friday", None, (None, "Warm-up")),
    ("SGP", "Barrel Race - Youth 3D Tuesday Warmup", 5, RACE),
    ("SGP", "Barrel Race - Flag Race Sat", 5, ("Flag race", None)),
    ("NextGen", "Friday - Warm Up | R1", None, RACE),
    ("SGP Brasil", "Três Tambores - Test Horse - Domingo", None, (None, "Test run")),
    ("SGP Brasil", "Três Tambores - Aberta", None, RACE),
    ("BBR", "Fastest Open Results", 5, RACE),
    ("google_sheets", "Slack Open", None, RACE),
]
ADD = """insert into barrel_db.results (source_platform, source_event_id, source_result_id, event_date, class_name,
  payout, rider_name, rider_key, horse_name, horse_key, sire, time_sec, run_type)
select x->>0, 'kind1', 'k' || o, '2024-05-01', x->>1, (x->>2)::numeric, 'Mock Kindred', 'mock kindred',
  'Mock Kindhorse', 'mock kindhorse', 'Mock Kindsire', case when x->>1 !~ 'Warm Up F' then 15 + o / 10.0 end, 'run'
from json_array_elements(:'rows'::json) with ordinality a(x, o);
insert into barrel_db.results (source_platform, source_event_id, source_result_id, event_date, class_name,
  rider_name, rider_key, run_type)
values ('SGP', 'kind1', 'draw', '2024-05-01', 'Barrel Race - Open', 'Mock Drawn', 'mock drawn', 'draw')"""
VIEW = "select pg_get_viewdef('barrel_db.results_money'::regclass)"
RECOUNT = "select md5(pg_get_functiondef('records.recount_names()'::regprocedure))"
SEEN = """select json_object_agg(source_result_id, json_build_array(sport, counts_as))
from barrel_db.results_money where source_event_id = 'kind1'"""
RACES = sum(kind == RACE for *_, kind in CLASSES)


@unittest.skipUnless(os.environ.get("NAMES_DB_URL"), "needs NAMES_DB_URL (a scratch database that may be wiped)")
class ClassKindsTest(unittest.TestCase):
    def setUp(self):
        sql("drop schema if exists records cascade")
        build()
        sql("alter table barrel_db.results add column if not exists row_uuid uuid default gen_random_uuid()")
        seed()
        apply()
        for file in BEFORE:
            sql(f"begin;\n{text(file)}\ncommit;")
        sql(ADD, rows=json.dumps(CLASSES))
        self.state = [sql(BODIES), sql(VIEW), sql(RECOUNT)]
        sql(f"begin;\n{text(FILE)}\ncommit;")

    def test_each_class_gets_its_sport_and_kind(self):
        seen = json.loads(sql(SEEN))
        for at, (_, name, _, kind) in enumerate(CLASSES, 1):
            with self.subTest(name):
                self.assertEqual(tuple(seen[f"k{at}"]), kind)
        self.assertEqual(seen["draw"], [None, "Running order"])

    def test_pages_show_every_run_with_its_label(self):
        rows = call("horsegpt_results_for", "k", "rider", "barrel", "mock kindred")
        self.assertEqual(len(rows), len(CLASSES))
        said = {r["class_name"]: (r["discipline"], r["place"]) for r in rows}
        for _, name, _, (sport, counts_as) in CLASSES:
            self.assertEqual(said[name], (sport or "Barrel racing", counts_as), name)
        runs = call("horsegpt_event_runs", "k", "barrel", "kind1", 500, 0)
        self.assertEqual(len(runs), len(CLASSES) + 1)
        self.assertEqual({r["place"] for r in runs if r["rider"] == "Mock Drawn"}, {"Running order"})

    def test_counts_hold_races_only(self):
        (foal,) = call("horsegpt_sire_progeny", "k", "Mock Kindsire")
        self.assertEqual(foal["results"], RACES)
        sql(LISTS)
        sql("select records.recount_names()")
        self.assertEqual(
            sql("select results from barrel_db.riders where rider_key = 'mock kindred'"),
            str(RACES),
        )
        sql("select records.undo_recount()")
        self.assertEqual(sql("select count(*) from barrel_db.riders where rider_key = 'mock kindred'"), "0")

    def test_the_money_board_leaves_other_sports_and_copies_out(self):
        sql("update barrel_db.results set dup_reason = 'copy' where source_result_id = 'k15'")
        self.assertEqual(sql("select horsegpt_read.refresh_summaries_live()"), "t")
        won = """select coalesce(sum((to_jsonb(l)->>'money')::numeric), 0) from horsegpt_read.leaderboards l
          where to_jsonb(l)::text like '%mock kindhorse%'"""
        paid = sum(pay or 0 for *_, pay, kind in CLASSES if kind == RACE) - 5
        self.assertEqual(float(sql(won)), paid)

    def test_a_word_can_be_switched_off(self):
        self.assertEqual(sql("select records.read_class_names()"), "0")
        sql("update records.class_words set is_on = false where id = 'poles'")
        sql("select records.read_class_names()")
        self.assertEqual(json.loads(sql(SEEN))["k1"], [None, None])

    def test_undo_puts_back_every_reader(self):
        sql(text(f"UNDO_{FILE}"))
        self.assertEqual([sql(BODIES), sql(VIEW), sql(RECOUNT)], self.state)
        sql(text(f"UNDO_{BEFORE[-1]}"))
        sql(text(f"UNDO_{BEFORE[-2]}"))


if __name__ == "__main__":
    unittest.main(verbosity=2)
