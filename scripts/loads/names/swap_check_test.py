#!/usr/bin/env python3
"""A load with swapped columns is stopped and leaves nothing behind; a good load goes through; the undo works.
Made-up rows on a scratch Postgres; the database is wiped first.
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 swap_check_test.py"""

import json
import os
import unittest

from no_times_test import text
from run_fixes_test import FILES
from scratch import build, sql

FILE = "20261224_records_16_swap_check.sql"
PIPELINE = """drop schema if exists pipeline cascade; create schema pipeline;
create table pipeline.quality_rules (id bigint generated always as identity primary key, source_slug text,
  field text not null,
  min_fill_pct numeric not null default 90, valid_pattern text, note text,
  unique nulls not distinct (source_slug, field));
create table pipeline.settings (key text primary key, value numeric not null, note text);
insert into pipeline.quality_rules (field) values ('rider_name'), ('horse_name'), ('time_sec');
create table raw.mock_load (rider_name text, horse_name text, time_sec numeric, place text, pulled_at timestamptz);
insert into raw.mock_load select 'Old ' || n, null, 99999, '$5', '2020-01-01' from generate_series(1, 50) n;
insert into barrel_db.riders (rider_key) select 'mock rider ' || n from generate_series(10, 50) n;
insert into barrel_db.horses (horse_key) select 'mock horse ' || n from generate_series(10, 50) n;"""
STATE = """select json_agg(to_jsonb(q) order by field)::text || (select count(*) from pipeline.settings)
from pipeline.quality_rules q"""
LOAD = """begin; insert into raw.mock_load (COLS, pulled_at) select VALUES, now() from generate_series(10, LAST) n;
select pipeline.stop_swapped('mock', '{raw.mock_load}', now()); commit;"""
GOOD = {
    "rider_name": "'Mock Rider ' || n",
    "horse_name": "'Mock Horse ' || n",
    "time_sec": "15 + n / 1000.0",
    "place": "n::text",
}


@unittest.skipUnless(os.environ.get("NAMES_DB_URL"), "needs NAMES_DB_URL (a scratch database that may be wiped)")
class SwapCheckTest(unittest.TestCase):
    def setUp(self):
        sql("drop schema if exists records cascade")
        build()
        for file in FILES:
            sql(f"begin;\n{text(file)}\ncommit;")
        sql(PIPELINE)
        self.state = sql(STATE)
        sql(f"begin;\n{text(FILE)}\ncommit;")

    def load(self, rows=40, **swap):
        """Load made-up runs and check them in one transaction, as run_due.py does; the rows kept afterwards."""
        cols = {**GOOD, **swap}
        rows_in = LOAD.replace("COLS", ", ".join(cols)).replace("VALUES", ", ".join(cols.values()))
        sql(rows_in.replace("LAST", str(9 + rows)))

    def kept(self):
        return int(sql("select count(*) - 50 from raw.mock_load"))

    def test_a_good_load_goes_through(self):
        self.load()
        self.load(rider_name="'New Person ' || n", horse_name="'New Mount ' || n")
        self.assertEqual(self.kept(), 80)

    def test_each_swap_is_stopped_and_nothing_is_kept(self):
        swaps = {
            "raw.mock_load.rider_name are known to us as a horse": {"rider_name": GOOD["horse_name"]},
            "raw.mock_load.horse_name are known to us as a rider": {"horse_name": GOOD["rider_name"]},
            "raw.mock_load.rider_name do not belong": {"rider_name": "'--  Mock ' || n || ' - 18.950 - $0.00'"},
            "raw.mock_load.horse_name do not belong": {"horse_name": "'Mock ' || n || ' $20'"},
            "raw.mock_load.time_sec do not belong": {"time_sec": "40000 + n"},
            "raw.mock_load.place do not belong": {"place": "'15.' || n"},
        }
        for says, swap in swaps.items():
            with self.subTest(says), self.assertRaisesRegex(RuntimeError, says):
                self.load(**swap)
        self.assertEqual(self.kept(), 0)

    def test_a_few_odd_values_do_not_stop_a_load(self):
        self.load(rider_name="case when n < 14 then '17.250' else 'Mock Rider ' || n end")
        self.load(rows=5, time_sec="40000 + n")
        self.assertEqual(self.kept(), 45)

    def test_undo(self):
        sql(text(f"UNDO_{FILE}"))
        self.assertEqual(json.dumps(sql(STATE)), json.dumps(self.state))


if __name__ == "__main__":
    unittest.main(verbosity=2)
