#!/usr/bin/env python3
"""PRCA rodeos get their names; a bare PRCA run is a copy of WPRA's or gets its own time; no pay counts twice;
the undo works.
Made-up rows on a scratch Postgres; the database is wiped first.
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 prca_test.py"""

import importlib.util
import json
import os
import unittest

from class_kinds_test import BEFORE, RECOUNT, VIEW
from class_kinds_test import FILE as KINDS
from no_times_test import BODIES, text
from scratch import ROOT, apply, build, call, seed, sql

FILE = "20261224_records_14_prca.sql"
SPEC = importlib.util.spec_from_file_location("prca_load", ROOT.parents[1] / "scripts/loads/prca_rodeos/load.py")
load = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(load)

LIKE_LIVE = """alter table barrel_db.results add column if not exists row_uuid uuid default gen_random_uuid();
alter table prca_db.rodeos add column circuit text, add column source text, add column source_id text,
  add primary key (rodeo_id);
create table raw.prca_rodeos_pull (rodeo_id int primary key, rodeo_number text, season_year int, name text,
  city text, state text, venue text,
  start_date date, end_date date, payout numeric, circuit_id int, website text, in_progress boolean,
  run_count int, source_url text not null,
  pulled_at timestamptz not null default now(), row_uuid uuid default gen_random_uuid());"""


def feed(number, city, start):
    """A rodeo as PRCA's feed gives it, padding and winners included."""
    said = {
        "RodeoId": number,
        "RodeoNumber": 77,
        "SeasonYear": 2025,
        "Name": f"Mock Days {number}  ",
        "City": city,
        "StateAbbrv": "TX",
        "StartDate": f"{start}T00:00:00",
        "EndDate": f"{start}T00:00:00",
        "Payout": 10.5,
        "CircuitId": 7,
        "InProgress": False,
        "Winners": [{"Contestant": {"BirthDate": "1990-01-01"}}],
    }
    return load.row(json.dumps({"error": None, "data": said}), f"https://feed.test/rodeo?id={number}")


RODEOS = [feed(90001, "Mocktown", "2025-03-01"), feed(90002, "Sampleburg", "2025-04-01")]
# rodeo, round, rider, time, place, pay: 90001 is on WPRA, 90002 is not
RUNS = [
    ("90001", "1", "Mock Ann", 15.01, "1", 500),
    ("90001", "2", "Mock Ann", 15.5, "9", 0),
    ("90001", "1", "Mock Bea", 15.2, "2", 300),
    ("90001", "1", "Mock Cat", 15.3, "3", 200),
    ("90001", "555", "Mock Ann", 30.51, "1", 900),
    ("90002", "999", "Mock Ann", 15.01, "4", 80),
    ("90002", "1", "Mock Dee", 0, "0", 0),
]
# list, rider, time, pay, copy
WPRA = [
    ("wpra.com", "Mock Ann", None, 500, None),
    ("WPRA", "Mock Ann", 15.01, 500, "wpra_copy"),
    ("WPRA", "Mock Ann", 15.5, None, None),
    ("wpra.com", "Mock Bea", None, 300, None),
]
ADD = """insert into prca_db.runs (season, event_code, rodeo_id, go_round, contestant_name, contestant_id,
  mark, place, payoff_grid, ride_timestamp)
select 2025, 'GB', x->>0, x->>1, x->>2, md5(x->>2) || '.0', (x->>3)::numeric, x->>4, (x->>5)::numeric,
  '2025-03-01T20:00:00'
from json_array_elements(:'runs'::json) x;
insert into barrel_db.results (source_view, discipline, source_event_id, rider_name, rider_key,
  rider_native_id, place)
select 'fact_runs', 'GB', rodeo_id, contestant_name, lower(contestant_name), contestant_id,
  place from prca_db.runs where rodeo_id like '9000%';
insert into barrel_db.results (source_platform, event_name, event_date, city, state, rider_name, rider_key,
  time_sec, payout, dup_reason)
select x->>0, 'Mocktown, TX Rodeo', '2025-03-01', 'Mocktown', 'TX', x->>1, lower(x->>1), (x->>2)::numeric,
  (x->>3)::numeric, x->>4
from json_array_elements(:'wpra'::json) x"""
ALL = "select json_agg(to_jsonb(r) order by row_uuid)::text from barrel_db.results r"
FIX = "select records.name_prca_rodeos(); select records.plan_prca_fixes()"
MOCKS = """select json_agg(json_build_array(source_platform, rider_name, source_event_id, go_round, time_sec,
  payout, dup_reason)
order by source_platform, rider_name, source_event_id,
  time_sec) from barrel_db.results where rider_name like 'Mock %' and rider_name <> 'Mock Kindred'"""


@unittest.skipUnless(os.environ.get("NAMES_DB_URL"), "needs NAMES_DB_URL (a scratch database that may be wiped)")
class PrcaTest(unittest.TestCase):
    def setUp(self):
        sql("drop schema if exists records cascade")
        build()
        sql(LIKE_LIVE)
        seed()
        apply()
        for file in [*BEFORE, KINDS]:
            sql(f"begin;\n{text(file)}\ncommit;")
        sql(ADD, runs=json.dumps(RUNS), wpra=json.dumps(WPRA))
        sql("\n".join(load.sql(RODEOS)))
        self.state = [sql(BODIES), sql(VIEW), sql(RECOUNT), sql(ALL), sql("select count(*) from prca_db.rodeos")]
        sql(f"begin;\n{text(FILE)}\ncommit;")

    def fix(self):
        sql(FIX)
        sql("select records.apply_run_fixes('prca')")

    def test_the_feed_s_empty_date_is_no_date(self):
        self.assertEqual((load.day("0001-01-01T00:00:00"), load.day("2025-03-01T00:00:00")), (None, "2025-03-01"))

    def test_the_feed_is_read_without_its_people(self):
        self.assertEqual(
            [RODEOS[0][k] for k in ("name", "start_date", "rodeo_number")], ["Mock Days 90001", "2025-03-01", "77"]
        )
        self.assertNotIn("1990", json.dumps(RODEOS))
        self.assertIsNone(load.row('{"data": null}', "https://feed.test/rodeo?id=1"))
        with self.assertRaises(ValueError):
            load.row('{"data": {"RodeoId": 5, "Name": "Mock"}}', "https://feed.test/rodeo?id=1")

    def test_planning_changes_no_run(self):
        sql(FIX)
        self.assertEqual(sql(ALL), self.state[3])

    def test_copies_are_marked_and_the_rest_filled(self):
        self.fix()
        self.assertEqual(
            json.loads(sql(MOCKS)),
            [
                ["PRCA", "Mock Ann", "90001", "Average", 30.51, None, None],
                # WPRA lists this rodeo: its pay stands
                ["PRCA", "Mock Ann", "90002", "Finals", 15.01, 80, None],  # same time at another rodeo is no copy
                ["PRCA", "Mock Cat", "90001", "1", 15.3, None, None],
                ["PRCA", "Mock Dee", "90002", "1", None, None, None],
                ["WPRA", "Mock Ann", None, None, 15.01, 500, "wpra_copy"],
                ["WPRA", "Mock Ann", None, None, 15.5, None, None],
                ["wpra.com", "Mock Ann", None, None, 15.01, 500, None],  # its time came from WPRA's other list
                ["wpra.com", "Mock Bea", None, None, 15.2, 300, None],  # and this one's from PRCA
                [None, "Mock Ann", "90001", None, None, None, "prca_copy"],
                [None, "Mock Ann", "90001", None, None, None, "prca_copy"],
                [None, "Mock Bea", "90001", None, None, None, "prca_copy"],
            ],
        )
        self.assertEqual(sql("select records.plan_prca_fixes()"), "0")

    def test_the_pages_say_the_rodeo_and_the_round(self):
        self.fix()
        rows = {r["event_name"]: r for r in call("horsegpt_results_for", "k", "rider", "barrel", "mock cat")}
        self.assertEqual(
            (rows["Mock Days 90001"]["event_src"], rows["Mock Days 90001"]["event_ref"]), ("prca", "90001")
        )
        (event,) = call("horsegpt_event_get", "k", "prca", "90002")
        self.assertEqual(event["name"], "Mock Days 90002")
        rounds = {r["go_round"] for r in call("horsegpt_event_runs", "k", "prca", "90001", 500, 0)}
        self.assertEqual(rounds, {"1", "2", "Average"})
        sql("select horsegpt_read.refresh_summaries_live()")
        self.assertEqual(sql("select count(*) from horsegpt_read.barrel_events where event_ref like '9000%'"), "0")

    def test_undo_puts_everything_back(self):
        self.fix()
        sql(text(f"UNDO_{FILE}"))
        now = [sql(BODIES), sql(VIEW), sql(RECOUNT), sql(ALL), sql("select count(*) from prca_db.rodeos")]
        self.assertEqual(now, self.state)
        sql(text(f"UNDO_{KINDS}"))


if __name__ == "__main__":
    unittest.main(verbosity=2)
