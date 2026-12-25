#!/usr/bin/env python3
"""WPRA's printed clock becomes a time, its go-round stands in its own column, and a rodeo loaded twice counts once.
Made-up rows on a scratch Postgres; the database is wiped first.
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 wpra_times_test.py"""

import json
import os
import unittest

import scored_sports_test as scored
import show_sport_test as sport
import time_as_pay_test as pay
from no_times_test import BODIES, text
from pulled_results_test import STATE
from scratch import call, one, sql

FILE = "20261225_records_34_wpra_times.sql"
TIMES = "20261225_records_25_other_times.sql"
OLD = "Mockville, TX 06/01/2019 Rodeo"
TWO, GONE = "Mocktwo, TX 06/01/2024 Rodeo", "Mockgone, TX 07/01/2024 Rodeo"
BARRELS = "Barrels (Barrels)"
# rodeo number, label, day, class, go, place, rider, clock and pay as they were read, the line WPRA printed, hidden as
FIRST = [
    ("5001", OLD, "2019-06-01", BARRELS, "1st Go", "1", "Mock Paid", "16.100", 500, None, None),
    ("5001", OLD, "2019-06-01", BARRELS, "2nd Go", "7", "Mock Paid", "17.200", 0, None, None),
    ("5001", OLD, "2019-06-01", BARRELS, "Average", "2", "Mock Paid", "33.300", 300, None, None),
    ("5001", OLD, "2019-06-01", BARRELS, "Bracket 1", "4", "Mock Bracket", "16.900", 0, None, None),
    ("5001", OLD, "2019-06-01", BARRELS, "1st Go", None, "Mock Zero", "0.000", 0, None, None),
    ("5001", OLD, "2019-06-01", BARRELS, "1st Go", "3", "Mock Misprint", "1.325", 40, None, None),
    ("5001", OLD, "2019-06-01", BARRELS, "1st Go", None, "Mock Code", "999.000", 0, None, None),
    ("5001", OLD, "2019-06-01", BARRELS, "Average", "9", "Mock Sum", "115.397", 0, None, None),
    (
        "5001",
        OLD,
        "2019-06-01",
        BARRELS,
        "1st Go",
        None,
        "Mock Old",
        "New",
        None,
        "-- Mock Old - New - 16.932 - $294.00",
        None,
    ),
    (
        "5001",
        OLD,
        "2019-06-01",
        BARRELS,
        "2nd Go",
        None,
        "Mock Old",
        "New",
        None,
        "-- Mock Old - New - 17.932 - $0.00",
        "x",
    ),
    (
        "5001",
        OLD,
        "2019-06-01",
        BARRELS,
        "2nd Go",
        None,
        "Mock Old",
        "New",
        None,
        "-- Mock Old - New - 17.932 - $0.00",
        "x",
    ),
    ("6001", TWO, "2024-06-01", BARRELS, "1st Go", "1", "Mock Twice", "15.500", 900, None, None),
    ("6001", TWO, "2024-06-01", BARRELS, "1st Go", "9", "Mock Unpaid", "16.500", 0, None, None),
    ("6001", TWO, "2024-06-01", BARRELS, "2nd Go", "8", "Mock Unpaid", "16.500", 0, None, None),
    ("6002", GONE, "2024-07-01", BARRELS, "1st Go", "5", "Mock Unpaid", "16.700", 0, None, None),
]
# one rider, the same clock and pay in three rounds; the reader dropped the round and hid two. The last is a true double
FIRST += [
    ("6001", TWO, "2024-06-01", BARRELS, go, "1", "Mock Rounds", "13.480", 700, None, hidden)
    for go, hidden in (("Round 2", None), ("Round 3", "x"), ("Round 9", "x"), ("Round 9", "x"))
]
# the second load: page, label, day, class, place, rider, clock, pay, hidden as
SECOND = [
    ("wpra-prorodeo-6001", TWO, "2024-06-01", f"{BARRELS} - 1st Go", "1", "Mock Twice", 15.5, 900, "wpra_copy"),
    ("wpra-prorodeo-6001", TWO, "2024-06-01", f"{BARRELS} - 1st Go", "9", "Mock Unpaid", 16.5, 0, None),
    ("wpra-prorodeo-6001", TWO, "2024-06-01", f"{BARRELS} - 2nd Go", "8", "Mock Unpaid", 16.5, 0, None),
    ("wpra-prorodeo-6001", TWO, "2024-06-01", f"{BARRELS} - 3rd Go", "3", "Mock Third", 16.9, None, None),
    *(
        ("wpra-prorodeo-6001", TWO, "2024-06-01", f"{BARRELS} - {n}", "1", "Mock Rounds", 13.48, 700, None)
        for n in "23"
    ),
    ("wpra-prorodeo-6002", GONE, "2024-07-01", f"{BARRELS} - 1st Go", "5", "Mock Unpaid", 16.7, 0, None),
    ("wpra-prorodeo-6003", "Mockalone, TX", "2024-08-01", f"{BARRELS} - 1st Go", "5", "Mock Unpaid", 16.8, 0, None),
]
ADD = """
alter table raw.wpra_results add column if not exists place text, add column if not exists go_label text,
  add column if not exists raw_line text, add column if not exists file_id text,
  add column if not exists row_number bigint;
insert into raw.wpra_results (wpra_rodeo_id, rodeo_label, start_date, class_name, go_label, go_name_raw, place, rider,
    time_raw, payoff, raw_line, file_id, row_number)
  select x->>0, x->>1, x->>2, x->>3, case when x->>4 !~ 'Bracket' then x->>4 end, (x->>3) || ' - ' || (x->>4), x->>5,
    x->>6, x->>7, '$' || (x->>8), x->>9, 'f', o from json_array_elements(:'first'::json) with ordinality a(x, o);
insert into barrel_db.results (row_uuid, source_platform, event_name, event_date, class_name, place, rider_name,
    rider_key, time_raw, payout, dup_reason, run_type)
  select gen_random_uuid(), 'wpra.com', x->>1, x->>2, x->>3, x->>5, x->>6, lower(x->>6), x->>7, (x->>8)::numeric,
    case when x->>10 is not null then 'wpra_exact_dup' end, 'run' from json_array_elements(:'first'::json) x;
insert into barrel_db.results (row_uuid, source_platform, source_event_id, event_name, event_date, class_name, place,
    rider_name, rider_key, time_sec, time_raw, payout, dup_reason, run_type)
  select gen_random_uuid(), 'WPRA', x->>0, x->>1, x->>2, x->>3, x->>4, x->>5, lower(x->>5), (x->>6)::numeric, x->>6,
    (x->>7)::numeric, x->>8, 'run' from json_array_elements(:'second'::json) x;
insert into barrel_db.results (row_uuid, source_platform, event_name, event_date, place, rider_name, rider_key,
    time_raw, payout, run_type)
  values (gen_random_uuid(), 'wpra.com_archive', 'Mockpast', '2009-05-01', '1', 'Mock Past', 'mock past', '16.58', 10,
    'run');
insert into raw.wpra_events (wpra_id, name, source_url)
  values ('6001', 'Mock Twofold Days', 'https://wpra.example/'), ('6002', 'Mock Gone Days', 'https://wpra.example/');
create temp table touched as select distinct 'rider' kind, rider_key k from barrel_db.results
  where source_platform in ('WPRA', 'wpra.com', 'wpra.com_archive') and rider_key like 'mock %';
select records.recount_touched();
select horsegpt_read.count_events('{wpra-prorodeo-6001,wpra-prorodeo-6002,wpra-prorodeo-6003}');
select horsegpt_read.names_events();
"""
MARKS = """select md5(concat((select string_agg(to_jsonb(s)::text, '' order by run_uuid) from records.second_fixes s),
  (select string_agg(concat(key, value), '' order by key) from records.settings),
  (select string_agg(run_uuid::text, '' order by run_uuid) from records.low_times)))"""
RUNS = (
    "select concat_ws(' ', runs, class_results, money) from records.name_runs where kind = 'rider' and name_key = :'k'"
)


def page(ref):
    return call("horsegpt_event_runs", "k", "barrel", ref, 500, 0)


def lines(rows, rider):
    got = [r for r in rows if r["rider"] == rider]
    return sorted((r["go_round"], r["time_sec"], r["place"], r["money"]) for r in got)


@unittest.skipUnless(os.environ.get("NAMES_DB_URL"), "needs NAMES_DB_URL (a scratch database that may be wiped)")
class WpraTimesTest(unittest.TestCase):
    def setUp(self):
        scored.ScoredSportsTest.setUp(self)
        for file in (pay.FILE, TIMES):
            sql(f"begin;\n{text(file)}\ncommit;")
        sql(ADD, first=json.dumps(FIRST), second=json.dumps(SECOND))
        sql(sport.NIGHT)
        self.state = [sql(q) for q in (BODIES, sport.RECORDS, STATE, MARKS)]
        sql(f"begin;\n{text(FILE)}\ncommit;")

    def test_the_time_and_the_go_round_stand_on_the_page(self):
        got = page("wpra-5001")
        self.assertEqual(
            lines(got, "Mock Paid"), [("1st Go", 16.1, "1", 500), ("2nd Go", 17.2, "7", 0), ("Average", 33.3, "2", 300)]
        )
        self.assertEqual(lines(got, "Mock Bracket"), [("Bracket 1", 16.9, "4", 0)])

    def test_a_code_is_no_time_and_a_sum_is_not_guessed(self):
        got = page("wpra-5001")
        self.assertEqual(lines(got, "Mock Code"), [("1st Go", None, "No time", 0)])
        self.assertEqual(lines(got, "Mock Sum"), [("Average", None, "9", 0)])
        self.assertEqual(lines(got, "Mock Zero"), [("1st Go", None, None, 0)])

    def test_a_misprinted_clock_is_no_time(self):
        self.assertEqual(lines(page("wpra-5001"), "Mock Misprint"), [("1st Go", None, "3", 40)])

    def test_two_last_names_keep_their_clock_and_pay(self):
        got = lines(page("wpra-5001"), "Mock Old")
        self.assertEqual([(t, m) for _, t, _, m in got], [(16.932, 294), (17.932, 0)])

    def test_the_old_archive_has_times(self):
        self.assertEqual(sql("select time_sec from barrel_db.results where event_name = 'Mockpast'"), "16.58")

    def test_a_run_loaded_twice_counts_once(self):
        self.assertEqual(sql(RUNS, k="mock unpaid"), "3 4 0")
        self.assertEqual(sql(RUNS, k="mock twice"), "1 1 900")

    def test_rounds_with_the_same_clock_all_stand(self):
        got = lines(page("wpra-6001"), "Mock Rounds")
        self.assertEqual(got, [(f"Round {n}", 13.48, "1", 700) for n in (2, 3, 9)])
        self.assertEqual(sql(RUNS, k="mock rounds"), "1 3 2100")

    def test_one_rodeo_has_one_page(self):
        whole = page("wpra-6001")
        self.assertEqual(
            sorted({r["rider"] for r in whole}), ["Mock Rounds", "Mock Third", "Mock Twice", "Mock Unpaid"]
        )
        for ref, main in (("wpra-prorodeo-6001", "wpra-6001"), ("wpra-prorodeo-6002", "wpra-6002")):
            self.assertEqual(page(ref), page(main))
            self.assertEqual(one("horsegpt_event_get", "k", "barrel", ref)["ref"], main)
            self.assertEqual(
                call("horsegpt_event_counts", "k", "barrel", ref), call("horsegpt_event_counts", "k", "barrel", main)
            )
        found = {r["ref"] for r in call("horsegpt_events_find", "k", "mock gone")}
        self.assertEqual(found, {"wpra-6002"})

    def test_a_rodeo_only_the_second_load_has_keeps_its_page(self):
        self.assertEqual(len(page("wpra-prorodeo-6003")), 1)

    def test_nobody_outside_reads_the_lists(self):
        for role in ("anon", "authenticated"):
            for table in ("wpra_lines", "wpra_copies"):
                self.assertEqual(sql(f"select has_table_privilege('{role}', 'records.{table}', 'select')"), "f")
            self.assertEqual(
                sql(f"select has_function_privilege('{role}', 'horsegpt_read.one_page(text,text)', 'execute')"), "f"
            )

    def test_undo(self):
        sql(text(f"UNDO_{FILE}"))
        self.assertEqual([sql(q) for q in (BODIES, sport.RECORDS, STATE, MARKS)], self.state)

    def test_undo_after_a_night(self):
        sql("select records.add_pulled(); select records.read_classes(); select horsegpt_read.names_events()")
        self.test_undo()


if __name__ == "__main__":
    unittest.main(verbosity=2)
