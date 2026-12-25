#!/usr/bin/env python3
"""A breakaway or a pole night whose classes print "Barrel Race" is no barrel race; a barrel race named after a goat is.
Made-up rows on a scratch Postgres; the database is wiped first.
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 show_sport_test.py"""

import json
import os
import unittest

import pulled_results_test as pulled
from no_times_test import BODIES, text
from scratch import call, one, sql

FILE = "20261225_records_28_show_sport.sql"
ADD = """insert into barrel_db.results (row_uuid, source_platform, source_event_id, source_result_id, event_name,
  event_date, class_name, rider_name, rider_key, horse_name, horse_key, time_sec, time_raw, place, payout)
select gen_random_uuid(), 'SGP', x->>0, 'sport' || o, x->>1, '2026-05-01', x->>2, x->>3, lower(x->>3), 'Mock Sporty',
  'mock sporty', (x->>4)::numeric, x->>4, '1', (x->>5)::numeric
from json_array_elements(:'rows'::json) with ordinality a(x, o)"""
LISTS = """select md5(concat((select string_agg(concat(run_uuid, middle), '' order by run_uuid)
  from records.low_times), (select string_agg(concat(key, value, note), '' order by key) from records.settings),
  pg_get_viewdef('barrel_db.results_money'::regclass)))"""
RECORDS = """select md5(string_agg(pg_get_functiondef(p.oid), '' order by p.oid::regprocedure::text)) from pg_proc p
where p.prokind = 'f' and p.pronamespace = 'records'::regnamespace"""
PULLED = """insert into raw.sgp_events_pull select '60', 'Mock Pen Breakaway', dates_text, venue, city_state
  from raw.sgp_events_pull where event_id = '51';
insert into raw.sgp_runs_pull (event_id, class_id, row_no, class_name, place, rider_name, time_raw, earnings,
    source_url, pulled_at)
  select '60', '1', (x->>0)::int, 'Open', '1', x->>1, x->>2, 5, replace(u.source_url, '51', '60'),
    u.pulled_at from json_array_elements(:'rows'::json) x,
    (select source_url, pulled_at from raw.sgp_runs_pull where event_id = '51' limit 1) u"""
OPEN = "Barrel Race - Open"
NIGHT = "select records.read_classes()"


def show(ref, name, times, cls=OPEN, pay=10):
    return [(ref, name, cls, f"Mock {ref} {i}", t, pay) for i, t in enumerate(times)]


ROWS = [
    *show("k1", "Mock Breakaway 2026", [3.1, 4.2, 13.9, 14.1, 5.5, 12.8]),
    *show("k2", "Mock Night Pole Bending", [21.5, 22.5, 23.5, 24.5, 25.5]),
    *show("k3", "Goofy Goat", [15.9, 16.1, 16.2, 16.4, 16.8]),
    *show("k4", "Mock Pole Championships", [15.2, 15.3, 15.4, 15.5, 15.6]),
    *show("k5", "Mock Barrels and Poles", [21.5, 22.5, 23.5, 24.5, 25.5]),
    *show("k6", "Mock Steer Wrestling", [6.1 + i / 10 for i in range(24)], "Steer Wrestling, Round 1"),
    *show("k6", "Mock Steer Wrestling", [38.9, 39.0, 39.1, 39.2, 39.3, 39.4], "Averages 1D"),
    *show("k7", "Mock Breakaway", [3.1, 4.2]),
    *show("k8", "Mock Weekend", [2.42], "Friday Breakaway"),
    *show("k8", "Mock Weekend", [15.5, 16.5]),
    *show("k9", "Mock Breakaway Finals", [3.1, 3.2, 3.3, 3.4, 13.4], "Friday Breakaway"),
    *show("k9", "Mock Breakaway Finals", [3.5, 13.6], "Saturday Open"),
    *show("k9", "Mock Breakaway Finals", [17.1, 17.2], "Open Barrels", 100),
    *show("k9", "Mock Breakaway Finals", [None, None], "Barrels Exhibition", 0),
    *show("k9", "Mock Breakaway Finals", [16.5, 16.6, 17.0, 17.1, 17.7], "Open 4D"),
    ("k2", "Mock Night Pole Bending", "Open Team Bi-Wrangle", "Mock Wrangler", 31.5, 20),
    ("k1", "Mock Breakaway 2026", OPEN, "Mock Both", 3.3, 500),
    ("k3", "Goofy Goat", OPEN, "Mock Both", 16.3, 70),
]


def said():
    return sql(pulled.STATE), sql(LISTS)


def sports(ref):
    rows = call("horsegpt_event_counts", "k", "barrel", ref)
    return {r["sport"]: (r["runs"], r["classes"]) for r in rows}


def rider(key):
    return sql("select concat_ws(' ', results, usd_won::int) from barrel_db.riders where rider_key = :'k'", k=key)


@unittest.skipUnless(os.environ.get("NAMES_DB_URL"), "needs NAMES_DB_URL (a scratch database that may be wiped)")
class ShowSportTest(unittest.TestCase):
    def setUp(self):
        pulled.PulledResultsTest.setUp(self)
        sql(ADD, rows=json.dumps(ROWS))
        sql("select records.read_class_names()")
        sql("""create temp table touched as select distinct k.kind, k.k from barrel_db.results r cross join lateral
          (values ('rider', r.rider_key), ('horse', r.horse_key)) k(kind, k) where r.source_event_id ~ '^k[0-9]$';
          select records.recount_touched();
          select horsegpt_read.count_events(array(select 'k' || n from generate_series(1, 9) n));
          delete from records.name_counts where name_key ~ '^mock (k[0-9]|both|sporty|wrangler)'""")
        sql(NIGHT)
        self.before = [sql(BODIES), sql(RECORDS), said()]
        self.assertEqual(rider("mock both"), "2 570")
        sql(f"begin;\n{text(FILE)}\ncommit;")

    def test_the_name_needs_a_second_sign(self):
        got = json.loads(sql("select json_object_agg(event_ref, concat_ws(' ', sport, why)) from records.show_sports"))
        self.assertEqual(
            got,
            {"k1": "Breakaway times", "k2": "Poles times", "k6": "Steer wrestling classes", "k9": "Breakaway times"},
        )

    def test_the_show_says_its_sport_and_which_classes_are_its_own(self):
        self.assertEqual(sports("k1"), {"Breakaway": (7, [OPEN])})
        self.assertEqual(sports("k6"), {"Steer wrestling": (30, ["Averages 1D", "Steer Wrestling, Round 1"])})
        self.assertEqual(sports("k8"), {"Breakaway": (1, ["Friday Breakaway"]), "Barrel racing": (2, [OPEN])})
        self.assertEqual(one("horsegpt_event_get", "k", "barrel", "k1")["discipline"], "Breakaway")
        self.assertEqual(one("horsegpt_event_get", "k", "barrel", "k3")["discipline"], "Barrel racing")
        found = {r["ref"]: r["discipline"] for r in call("horsegpt_events_find", "k", "mock night pole")}
        self.assertEqual(found, {"k2": "Poles"})

    def test_a_barrel_race_at_such_a_show_stays_one(self):
        got = call("horsegpt_event_counts", "k", "barrel", "k9")
        says = {(r["sport"], r["counts_as"]): (r["runs"], r["classes"]) for r in got}
        self.assertEqual(
            says,
            {
                ("Breakaway", None): (7, ["Friday Breakaway", "Saturday Open"]),
                ("Barrel racing", None): (7, ["Open 4D", "Open Barrels"]),
                ("Barrel racing", "Exhibition"): (2, ["Barrels Exhibition"]),
            },
        )
        self.assertEqual(one("horsegpt_event_get", "k", "barrel", "k9")["discipline"], "Barrel racing")

    def test_a_sport_without_signs_takes_its_averages_along(self):
        self.assertEqual(sql("select barrels from records.show_sports where event_ref = 'k6'"), "{}")
        self.assertEqual(one("horsegpt_event_get", "k", "barrel", "k6")["discipline"], "Steer wrestling")

    def test_a_team_game_at_a_pole_night_is_not_poles(self):
        self.assertEqual((sports("k2")["Bi-wrangle"][0], rider("mock wrangler")), (1, "0"))

    def test_its_runs_and_money_leave_the_barrel_counts(self):
        self.assertEqual((rider("mock both"), rider("mock k1 0")), ("1 70", "0"))
        self.assertEqual(
            sql("select concat_ws(' ', runs, money::int) from records.name_runs where name_key = 'mock both'"), "1 70"
        )

    def test_its_quick_times_show_again(self):
        got = {r["rider"]: float(r["time_sec"]) for r in call("horsegpt_event_runs", "k", "barrel", "k1", 500, 0)}
        self.assertEqual((got["Mock k1 0"], got["Mock Both"]), (3.1, 3.3))

    def test_a_show_switched_off_goes_back_to_barrels(self):
        sql("update records.show_sports set is_on = false where event_ref = 'k1'")
        sql(NIGHT)
        self.assertEqual((rider("mock both"), list(sports("k1"))), ("2 570", ["Barrel racing"]))

    def test_a_show_that_no_longer_fits_goes_back(self):
        sql("update barrel_db.results set event_name = 'Mock Barrels' where source_event_id = 'k2'")
        sql(NIGHT)
        self.assertEqual((rider("mock k2 0"), list(sports("k2"))), ("1 10", ["Barrel racing", "Bi-wrangle"]))

    def test_a_quiet_night_counts_nothing_again(self):
        state = said()
        self.assertEqual(json.loads(sql(NIGHT))["shows_recounted"], 0)
        self.assertEqual(said(), state)

    def test_a_pulled_breakaway_is_none_on_its_first_night(self):
        sql(
            PULLED,
            rows=json.dumps([[i, f"MOCK LOOP {i}", f"{t:.3f}"] for i, t in enumerate([2.9, 3.4, 13.1, 4.4, 5.0])]),
        )
        self.assertEqual(json.loads(sql("select records.add_pulled()"))["added"], 5)
        self.assertEqual((rider("mock loop 0"), sports("sgp-60")), ("0", {"Breakaway": (5, [OPEN])}))

    def test_nobody_outside_reads_the_lists(self):
        for table in ("show_sports", "show_sport_proofs"):
            for role in ("anon", "authenticated"):
                self.assertEqual(sql(f"select has_table_privilege('{role}', 'records.{table}', 'select')"), "f")
        allowed = "select has_function_privilege('{}', 'public.horsegpt_event_counts(text,text,text)', 'execute')"
        self.assertEqual([sql(allowed.format(r)) for r in ("anon", "authenticated")], ["t", "f"])

    def test_undo(self):
        sql(NIGHT)
        sql(text(f"UNDO_{FILE}"))
        self.assertEqual([sql(BODIES), sql(RECORDS), said()], self.before)

    def test_the_undo_before_it_still_works(self):
        """A night adds a pulled breakaway and gives a show back; both undos leave no rider behind."""
        sql(PULLED, rows=json.dumps([[i, f"MOCK LOOP {i}", f"{3 + i / 10:.3f}"] for i in range(5)]))
        sql(f"select records.add_pulled(); {NIGHT}; select horsegpt_read.names_events()")
        sql("update barrel_db.results set event_name = 'Mock Barrels' where source_event_id = 'k2'")
        sql(NIGHT)
        mine = "select count(*) from records.name_counts where name_key like 'mock k2%'"
        self.assertEqual(sql(mine), "5")
        sql(text(f"UNDO_{FILE}"))
        self.assertEqual(sql(mine), "0")
        sql(text(f"UNDO_{pulled.FILE}"))
        left = "select count(*) from barrel_db.riders where rider_key like 'mock loop%'"
        self.assertEqual((sql(left), sql("select count(*) from records.name_counts")), ("0", "0"))


if __name__ == "__main__":
    unittest.main(verbosity=2)
