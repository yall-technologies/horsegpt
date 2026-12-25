#!/usr/bin/env python3
"""Pulled lines we don't hold become results on their show's page; doubtful ones wait with the reason, and the undo
takes back only what was added. Made-up rows on a scratch Postgres; the database is wiped first.
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 pulled_results_test.py"""

import json
import os
import unittest

import show_facts_test as facts
from new_runs_test import LISTS
from no_times_test import BODIES, text
from scratch import call, one, sql

FILE = "20261225_records_27_pulled_results.sql"
NEW, KINDS = "20261224_records_10_new_runs.sql", "20261224_records_13_kinds.sql"
WPRA = "https://wpra.example/?month=12"
SGP = "https://sgp.example/?page=mainres&evt="
APRA = "https://apra.example/"
RAW = """
alter table raw.wpra_results add column if not exists go_name_raw text, add column if not exists rider text,
  add column if not exists time_raw text;
create table raw.wpra_results_pull (row_key text primary key, rodeo_id text, rodeo text, rodeo_type text, go_name text,
  place int, rider_name text, time_or_score text, money numeric, source_url text, pulled_at timestamptz);
create table raw.sgp_events_pull (event_id text primary key, event_name text, dates_text text, venue text,
  city_state text);
create table raw.sgp_runs_pull (event_id text, class_id text, row_no int, class_name text, place text, draw text,
  rider_name text, rider_site_id text, member_number text, horse_name text, horse_site_id text,
  registration_number text, owner_name text, time_raw text, earnings numeric, source_url text, pulled_at timestamptz);
create table raw.barrelentrypro_runs (entry_id text primary key, event_id text, event_name text, venue text, city text,
  state text, event_date date, event_status text, class_id text, class_name text, draw_position int, rider_name text,
  horse_name text, rider_site_id text, horse_site_id text, final_time numeric, source_url text, pulled_at timestamptz);
create table raw.apra_results_files (media_id int primary key, posted_at timestamptz, rodeo text, date_from text,
  date_to text, source_url text);
create table raw.apra_results_rows (media_id int, row_no int, event text, round int, place int, competitor text,
  mark text, money numeric, source_url text, pulled_at timestamptz);
"""
SEEN = "2026-12-19"
FINALS, HELD = ("900", "Mockton, NV 12/03/2026 - 12/12/2026"), ("901", "Oldtown, TX 05/01/2026")
SOON = ("9902", "Laterville, TX 01/01/2099")
# rodeo, go, place, rider, time, pay, pulled
WPRA_ROWS = [
    (*FINALS, "NFR (Barrels) - Round 1", 1, "Mock Champ", "13.500", 900, SEEN),
    (*FINALS, "NFR (Barrels) - Round 2", 2, "Mock Champ", "13.700", 800, SEEN),
    (*FINALS, "Mockton, NV Guaranteed Prize Money (Barrels) - 1st Go", None, "Mock Champ", "0.000", 10000, SEEN),
    (*FINALS, "NFR (Barrels) - Round 1", 5, "Mock Moved", "13.900", 0, "2026-12-14"),
    (*FINALS, "NFR (Barrels) - Round 1", 6, "Mock Moved", "13.900", 0, SEEN),
    (*FINALS, "NFR (Barrels) - Round 1", 7, "Mock Twotimes", "14.100", 0, "2026-12-14"),
    (*FINALS, "NFR (Barrels) - Round 1", 8, "Mock Twotimes", "14.200", 0, SEEN),
    (*FINALS, "NFR (Barrels) - Round 3", 1, "Mock Words", "soon", 0, SEEN),
    (*HELD, "Barrels (Barrels) - 1st Go", 1, "Mock Same", "17.000", 0, SEEN),
    (*HELD, "Barrels (Barrels) - 1st Go", 2, "Mock Fixed", "17.200", 0, SEEN),
    (*SOON, "Barrels (Barrels) - 1st Go", 1, "Mock Early", "17.000", 0, SEEN),
]
# show, class, line, class name, place, rider, horse, registration, time, pay
SGP_ROWS = [
    ("50", "1", 1, "Open", "1", "MOCK HELD", "MOCK OLD", "X", "15.000", 50),
    ("50", "2", 1, "Youth", "1", "MOCK YOUNG", "MOCK PONY", "X", "16.000", None),
    ("51", "3", 1, "Open 4D", "1", "MOCK FAST", "MOCK ROCKET", "7654321", "15.500", 100),
    ("51", "3", 2, "Open 4D", "2", "MOCK SLOW", "MOCK SNAIL", "X", "1,000.000", None),
    ("51", "3", 3, "Open 4D", "3", "MOCK WAIT", "MOCK DRAW", "X", None, None),
    ("51", "3", 4, "Open 4D", "4", None, "MOCK LOOSE", "X", "15.900", None),
    ("52", "4", 1, "Open", "1", "MOCK RUSH", "MOCK HURRY", "X", "15.100", None),
]
SGP_SHOWS = [
    ("50", "Held Bash", "05/02/2026", "Old Pen", "Mockton, TX"),
    ("51", "New Bash", "06/06/2026 to 06/07/2026", "New Pen", "Mockville, MO"),
    ("52", "Late Bash", "12/18/2026 to 12/20/2026", "Late Pen", "Mockburg, OK"),
]
# file, day it came out, rodeo, from, to; then file, line, class, place, rider, time, pay
APRA_FILES = [
    (1, "2026-12-08", "MOCK DOWNS RODEO NSW, 2026", "28-11-2026", "29-11-2026"),
    (2, "2026-12-09", "MOCK DOWNS RODEO NSW, 2026", "28-11-2026", "29-11-2026"),
    (3, "2026-02-20", "MOCK FLAT RODEO VIC, 2026 VIC", None, None),
    (5, "2026-02-03", "MOCK FLAT RODEO VIC, 2026 VIC", "24-01", "2026"),
    (4, "2026-04-01", "MOCK CREEK RODEO QLD, 2026 QLD", None, None),
]
APRA_ROWS = [
    (1, 1, "BARREL RACE", 1, "Mock Sheila", "17.5", 100),
    (2, 1, "BARREL RACE", 1, "Mock Sheila", "17.500", 110),
    (2, 2, "JUNIOR BARREL RACE", 0, "Mock Junior", "18.1", 0),
    (2, 3, "BULL RIDE", 1, "Mock Bull", "80", 500),
    (3, 1, "BARREL RACE", 1, "Mock Jillaroo", "17.9", 90),
    (4, 1, "BARREL RACE", 1, "Mock Again", "18.250", 90),
]
BEP_ROWS = [
    ("e1", "b1", "$$500 added Mock", "2026-10-01", "complete", "Mock Paper", "4", 16.25),
    ("e2", "b1", "$$500 added Mock", "2026-10-01", "complete", "Mock Paper", "Mock Real", None),
    ("e3", "b2", None, None, None, "Mock Nowhere", "Mock Lost", 16.5),
]
LOAD = """
insert into raw.wpra_results (wpra_rodeo_id, go_name_raw, rider, time_raw)
  values ('901', 'Barrels (Barrels) - 1st Go', 'Mock Same', '17.000');
insert into raw.wpra_results_pull select 'k' || o, x->>0, x->>1, 'Rodeo', x->>2, (x->>3)::int, x->>4, x->>5,
  (x->>6)::numeric, :'wpra', (x->>7)::timestamptz from json_array_elements(:'wrows'::json) with ordinality a(x, o);
insert into raw.sgp_events_pull select x->>0, x->>1, x->>2, x->>3, x->>4 from json_array_elements(:'shows'::json) x;
insert into raw.sgp_runs_pull (event_id, class_id, row_no, class_name, place, rider_name, horse_name,
    registration_number, time_raw, earnings, source_url, pulled_at)
  select x->>0, x->>1, (x->>2)::int, x->>3, x->>4, x->>5, x->>6, x->>7, x->>8, (x->>9)::numeric,
    :'sgp' || (x->>0) || '&categ=' || (x->>1), '2026-12-19' from json_array_elements(:'srows'::json) x;
insert into raw.apra_results_files select (x->>0)::int, (x->>1)::timestamptz, x->>2, x->>3, x->>4,
  :'apra' || (x->>0) from json_array_elements(:'files'::json) x;
insert into raw.apra_results_rows select (x->>0)::int, (x->>1)::int, x->>2, 1, (x->>3)::int, x->>4, x->>5,
  (x->>6)::numeric, :'apra' || (x->>0), '2026-12-19' from json_array_elements(:'arows'::json) x;
insert into raw.barrelentrypro_runs (entry_id, event_id, event_name, event_date, event_status, class_name, rider_name,
    horse_name, final_time, source_url, pulled_at)
  select x->>0, x->>1, x->>2, (x->>3)::date, x->>4, 'Open', x->>5, x->>6, (x->>7)::numeric, 'bep/' || (x->>1),
    '2026-12-19' from json_array_elements(:'brows'::json) x;
insert into barrel_db.results (source_platform, source_event_id, source_url, class_name, rider_name, rider_key,
    horse_name, horse_key, time_sec)
  values ('SGP', '7001', :'sgp' || '50&categ=1', 'Barrel Race - Open', 'MOCK HELD', 'mock held', 'MOCK OLD', 'mock old',
    15), ('APRA', 'apra_mock-creek', 'old', 'BARREL RACE', 'Mock Again', 'mock again', null, null, 18.25);
"""
STATE = """select md5(string_agg(t, '' order by t)) from (select to_jsonb(r)::text t from barrel_db.results r
  union all select to_jsonb(p)::text from barrel_db.riders p union all select to_jsonb(h)::text from barrel_db.horses h
  union all select to_jsonb(e)::text from horsegpt_read.barrel_events e
  union all select concat(e.event_ref, e.name, e.results) from horsegpt_read.ent_event e
  union all select concat(j.jobname, j.schedule) from cron.job j
  union all select to_jsonb(n)::text from records.name_runs n) x"""
WAITING = """select json_object_agg(run ->> 'rider_name', why) from records.pull_lines
where added_at is null and run ->> 'rider_name' is not null"""


def rows(ref):
    return json.loads(
        sql(
            "select coalesce(json_agg(r order by class_name, place), '[]') from barrel_db.results r "
            "where source_event_id = :'ref'",
            ref=ref,
        )
    )


def waits():
    return json.loads(sql(WAITING))


@unittest.skipUnless(os.environ.get("NAMES_DB_URL"), "needs NAMES_DB_URL (a scratch database that may be wiped)")
class PulledResultsTest(unittest.TestCase):
    def setUp(self):
        facts.ShowFactsTest.setUp(self)
        sql(LISTS)
        if sql("select to_regprocedure('records.recount_names()') is null") == "t":
            sql(
                "create table records.name_counts (kind text, name_key text, old jsonb,"
                "counted_at timestamptz not null default now(), primary key (kind, name_key))"
            )
        sql(RAW)
        sql(
            LOAD,
            wpra=WPRA,
            sgp=SGP,
            apra=APRA,
            wrows=json.dumps(WPRA_ROWS),
            shows=json.dumps(SGP_SHOWS),
            srows=json.dumps(SGP_ROWS),
            files=json.dumps(APRA_FILES),
            arows=json.dumps(APRA_ROWS),
            brows=json.dumps(BEP_ROWS),
        )
        sql(
            "select horsegpt_read.refresh_summaries_live(); select records.read_classes();"
            "select horsegpt_read.names_events()"
        )
        self.before = [sql(BODIES), sql(STATE)]
        sql(f"begin;\n{text(FILE)}\ncommit;")

    def test_a_new_rodeo_gets_its_page(self):
        got = rows("wpra-prorodeo-900")
        self.assertEqual(
            [(r["class_name"][:23], r["rider_name"], r["place"], r["time_sec"], r["payout"]) for r in got],
            [
                ("Mockton, NV Guaranteed ", "Mock Champ", None, None, 10000),
                ("NFR (Barrels) - Round 1", "Mock Champ", "1", 13.5, 900),
                ("NFR (Barrels) - Round 1", "Mock Moved", "6", 13.9, 0),
                ("NFR (Barrels) - Round 2", "Mock Champ", "2", 13.7, 800),
            ],
        )
        self.assertEqual(
            {(r["event_date"], r["event_end_date"], r["city"], r["state"]) for r in got},
            {("2026-12-03", "2026-12-12", "Mockton", "NV")},
        )
        page = one("horsegpt_event_get", "k", "barrel", "wpra-prorodeo-900")
        self.assertEqual((page["name"], page["start_date"]), ("Mockton, NV Rodeo", "2026-12-03"))

    def test_prize_money_is_pay_and_not_a_run(self):
        counts = {
            r["sport"]: (r["runs"], r["class_results"])
            for r in call("horsegpt_event_counts", "k", "barrel", "wpra-prorodeo-900")
        }
        self.assertEqual(counts, {"Barrel racing": (3, 4)})
        champ = "select concat_ws(' ', runs, class_results, money::int) from records.name_runs where name_key = '{}'"
        self.assertEqual(sql(champ.format("mock champ")), "2 3 11700")

    def test_a_new_class_stands_on_the_page_of_its_show(self):
        self.assertEqual([r["rider_name"] for r in rows("7001")], ["MOCK HELD", "MOCK YOUNG"])
        self.assertEqual(rows("sgp-50"), [])

    def test_a_new_show_under_the_master_columns(self):
        got = {r["rider_name"]: r for r in rows("sgp-51")}
        fast, slow, draw = (got[f"MOCK {n}"] for n in ("FAST", "SLOW", "WAIT"))
        self.assertEqual(
            [fast[k] for k in ("horse_reg_no", "time_sec", "payout", "place", "run_type", "horse_key")],
            ["7654321", 15.5, 100, "1", "placing", "mock rocket"],
        )
        self.assertEqual((slow["time_sec"], slow["horse_reg_no"], slow["run_type"]), (1000, None, "run"))
        self.assertEqual((draw["place"], draw["run_type"]), (None, "draw"))
        page = one("horsegpt_event_details", "k", "barrel", "sgp-51")
        self.assertEqual((page["venue"], page["end_date"]), ("New Pen", "2026-06-07"))

    def test_the_newest_report_of_an_australian_rodeo(self):
        got = rows("apra_mock-downs-rodeo-nsw-2026")
        self.assertEqual(
            [(r["rider_name"], r["payout"], r["place"], r["payout_currency"]) for r in got],
            [("Mock Sheila", 110, "1", "AUD"), ("Mock Junior", 0, None, "AUD")],
        )
        self.assertEqual(
            (got[0]["event_date"], got[0]["event_end_date"], got[0]["state"]), ("2026-11-28", "2026-11-29", "NSW")
        )
        self.assertEqual(rows("apra_mock-flat-rodeo-vic-2026")[0]["event_date"], "2026-01-24")

    def test_barrelentrypro(self):
        got = rows("bep-b1")
        self.assertEqual(
            {(r["event_name"], r["horse_name"], r["time_sec"], r["run_type"]) for r in got},
            {("$500 added Mock", None, 16.25, "run"), ("$500 added Mock", "Mock Real", None, "draw")},
        )

    def test_what_waits_says_why(self):
        got = waits()
        self.assertEqual(got.pop("Mock Sheila"), "a newer report of this rodeo is out")
        self.assertEqual(
            got,
            {
                "Mock Moved": "an older print of the same line",
                "Mock Twotimes": "WPRA printed two times for this run",
                "Mock Words": "the time can not be read",
                "Mock Fixed": "we hold this rodeo, and WPRA has changed this line since",
                "Mock Early": "the show is not over long enough",
                "MOCK RUSH": "read before the show was over",
                "Mock Again": "we hold this rodeo from another report",
                "Mock Nowhere": "the site does not say the show is over",
            },
        )
        self.assertEqual(sql("select why from records.pull_lines where run ->> 'rider_name' is null"), "no rider")

    def test_a_second_night_adds_nothing(self):
        state = sql(STATE)
        self.assertEqual(json.loads(sql("select records.add_pulled()"))["added"], 0)
        self.assertEqual(sql(STATE), state)

    def test_a_name_counts_its_new_runs(self):
        self.assertEqual(
            sql("select concat(rider_name, results, usd_won) from barrel_db.riders where rider_key = 'mock fast'"),
            "MOCK FAST1100",
        )

    def test_nobody_outside_reads_the_lines(self):
        for table in ("pull_lines", "pull_shows", "pull_readers"):
            for role in ("anon", "authenticated"):
                self.assertEqual(sql(f"select has_table_privilege('{role}', 'records.{table}', 'select')"), "f")

    def test_it_runs_before_the_classes(self):
        self.assertEqual(sql("select schedule from cron.job where jobname = 'horsegpt-new-results'"), "0 9 * * *")

    def test_undo(self):
        sql(text(f"UNDO_{FILE}"))
        self.assertEqual([sql(BODIES), sql(STATE)], self.before)


if __name__ == "__main__":
    unittest.main(verbosity=2)
