#!/usr/bin/env python3
"""A word in the time column says what it means: a no time is a run without a time or a place, a scratch is no run.
Made-up rows on a scratch Postgres; the database is wiped first.
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 time_words_test.py"""

import json
import os
import unittest

import show_sport_test as sport
import wpra_times_test as wpra
from no_times_test import BODIES, text
from pulled_results_test import STATE
from scratch import call, sql

FILE = "20261225_records_35_time_words.sql"
# site, rider, division, time as printed, the clock read from it, place, run type; then what the pages say
ROWS = [
    (("SGP Brasil", "Brasil One", None, "16.100", 16.1, "1", "run"), "1"),
    (("SGP Brasil", "Brasil Two", None, "sat", None, "2", "run"), "No time"),
    (("SGP Brasil", "Brasil Three", None, "NC", None, "3", "run"), "Out"),
    (("eBarrelRacing", "Beside", "0", "nt15.234", 15.234, None, "run"), "No time"),
    (("eBarrelRacing", "Fifth", "5D", "NT", None, "5", "run"), "5"),
    (("eBarrelRacing", "Drawn", None, "N/T", None, None, "draw"), "No time"),
    (("eBarrelRacing", "Order", None, None, None, None, "draw"), "Running order"),
    (("eBarrelRacing", "Scratch", "NT", "NT-Scratch", None, None, "run"), "Out"),
    (("eBarrelRacing", "Pattern", "1D", "NT/BP", None, None, "run"), "No time"),
    (("eBarrelRacing", "Thrown", None, "DQ", None, None, "run"), "DQ"),
    (("eBarrelRacing", "Noon", None, "12:00 pm", None, None, "run"), None),
    (("eBarrelRacing", "Unsaid", None, "TO", None, None, "run"), None),
    (("eBarrelRacing", "Sat", None, "sat", None, "4", "run"), "4"),
    (("eBarrelRacing", "Office", None, "NT", None, "999", "run"), "No time"),
    (("SGP", "Listed", None, "NT", None, "9", "run"), "No time"),
    (("SaddleBook", "Coded", None, "NT (99.999)", None, None, "run"), "No time"),
]
ADD = """insert into barrel_db.results (row_uuid, source_platform, source_event_id, source_result_id, event_name,
  event_date, class_name, go_round, rider_name, rider_key, horse_name, horse_key, division, time_raw, time_sec, place,
  run_type)
select gen_random_uuid(), x->>0, 'word1', 'word' || o, 'Mock Words', '2026-05-02', 'Open', '2nd Go', 'Mock ' || (x->>1),
  lower('Mock ' || (x->>1)), 'Mock Worder', 'mock worder', x->>2, x->>3, (x->>4)::numeric, x->>5, x->>6
from json_array_elements(:'rows'::json) with ordinality a(x, o);
create temp table touched as select distinct k.kind, k.k from barrel_db.results r cross join lateral
  (values ('rider', r.rider_key), ('horse', r.horse_key)) k(kind, k) where r.source_event_id = 'word1';
select records.recount_touched(); select horsegpt_read.count_events(array['word1'])"""
RUNS = "select concat_ws(' ', runs, class_results) from records.name_runs where (kind, name_key) = (:'t', :'k')"


@unittest.skipUnless(os.environ.get("NAMES_DB_URL"), "needs NAMES_DB_URL (a scratch database that may be wiped)")
class TimeWordsTest(unittest.TestCase):
    def setUp(self):
        wpra.WpraTimesTest.setUp(self)
        sql(ADD, rows=json.dumps([row for row, _ in ROWS]))
        sql(sport.NIGHT)
        self.state = [sql(q) for q in (BODIES, sport.RECORDS, STATE)]
        self.assertEqual(sql(RUNS, t="horse", k="mock worder"), "14 14")
        sql(f"begin;\n{text(FILE)}\ncommit;")

    def test_the_show_page(self):
        got = {r["rider"][5:]: r["place"] for r in call("horsegpt_event_runs", "k", "barrel", "word1", 500, 0)}
        self.assertEqual(got, {row[1]: says for row, says in ROWS})

    def test_the_riders_page_says_the_same_and_the_go_round(self):
        for row, says in ROWS:
            (line,) = call("horsegpt_results_for", "k", "rider", "barrel", f"mock {row[1].lower()}", 50, 0)
            self.assertEqual((line["place"], line["go_round"]), (says, "2nd Go"), row[1])

    def test_a_no_time_is_a_run_and_a_scratch_is_none(self):
        self.assertEqual(sql(RUNS, t="horse", k="mock worder"), "13 13")
        self.assertEqual(
            [sql(RUNS, t="rider", k=f"mock {k}") for k in ("brasil two", "brasil three", "drawn", "scratch")],
            ["1 1", "", "1 1", ""],
        )

    def test_nobody_outside_reads_the_list(self):
        for role in ("anon", "authenticated"):
            self.assertEqual(sql(f"select has_table_privilege('{role}', 'records.time_words', 'select')"), "f")
            call_it = f"has_function_privilege('{role}', 'horsegpt_read.time_word_code(text,text)', 'execute')"
            self.assertEqual(sql(f"select {call_it}"), "f")

    def test_undo(self):
        sql(text(f"UNDO_{FILE}"))
        self.assertEqual([sql(q) for q in (BODIES, sport.RECORDS, STATE)], self.state)


if __name__ == "__main__":
    unittest.main(verbosity=2)
