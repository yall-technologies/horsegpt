#!/usr/bin/env python3
"""Horses and riders the wrong way round at the last lists, a cut-off sum as a name, and a place before the horse's
name go where they belong. Made-up rows on a scratch Postgres; the database is wiped first.
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 numbered_horses_test.py"""

import json
import os
import unittest

import show_sport_test as sport
import wrong_columns_test as columns
from no_times_test import BODIES, text
from pulled_results_test import STATE
from scratch import call, sql

FILE = "20261226_records_37_swapped_and_numbered.sql"
EBR, ABCRA = "eBarrelRacing", "ABCRA"
HORSES, LADIES = "OPEN BARREL HORSE", "LADIES BARREL"
# as printed: site, show, class, division, place, rider, horse, time, pay; then rider, horse, place and town
ROWS = [
    (
        (EBR, "ebr-1498", "Jr. 1st Go", None, "1", "MOCK TRUCKER", "MOCKED, KELLY/ Mock Town, TX (17)", "15.5", 90),
        ["KELLY MOCKED", "MOCK TRUCKER", "1", "Mock Town, TX"],
    ),
    (
        (EBR, "ebr-1498", "Youth 1st Go", None, "2", "MOCK PEPPY", "McMOCK, ANN LEE/ Mockville, OK", "15.6", 80),
        ["ANN LEE McMOCK", "MOCK PEPPY", "2", "Mockville, OK"],
    ),
    (
        (EBR, "ebr-1499", "Jr. 1st Go", None, "1", "Mock Elsewhere", "MOCK, A/ Town, TX", "15.7", 70),
        ["Mock Elsewhere", "MOCK, A/ Town, TX", "1", None],
    ),
    (
        (ABCRA, "mock_1", HORSES, None, "3", "MOCK YANKEE", "MOCK BUSH", None, None),
        ["MOCK BUSH", "MOCK YANKEE", "3", None],
    ),
    ((ABCRA, "mock_2", LADIES, None, "4", "$ 25", "MOCK EMMA", None, None), ["MOCK EMMA", None, "4", None]),
    ((ABCRA, "mock_2", LADIES, None, "5", "Mrs MOCK DONNA", "$", None, None), ["MOCK DONNA", None, "5", None]),
    ((ABCRA, "mock_3", "ROOKIE BARREL", None, "6", "Ms MOCK TUI", None, None, 60), ["MOCK TUI", None, "6", None]),
    (
        (EBR, "ebr-20", "Derby", "1D", None, "Mock Green", "7.Mock Leader", "16.1", 50),
        ["Mock Green", "Mock Leader", "7", None],
    ),
    (
        (EBR, "ebr-697", "Derby", None, "2", "Mock Grey", "2. Mock Hank", "16.2", 40),
        ["Mock Grey", "Mock Hank", "2", None],
    ),
    (
        (EBR, "ebr-21", "Derby", None, None, "Mock Blue", "9.Mock Stays", "16.3", 30),
        ["Mock Blue", "9.Mock Stays", None, None],
    ),
]
LINES = """select json_agg(json_build_array(rider_name, horse_name, place, rider_hometown)
  order by substring(source_result_id from 4)::int) from barrel_db.results where source_result_id like 'num%'"""
KEYS = "select count(*) from barrel_db.results where rider_key is distinct from records.barrel_key(rider_name)"
FIXED = "select count(*) from records.second_fixes where source = 'swapped_and_numbered'"
MONEY = "select concat_ws('|', count(*), sum(payout)) from barrel_db.results"


@unittest.skipUnless(os.environ.get("NAMES_DB_URL"), "needs NAMES_DB_URL (a scratch database that may be wiped)")
class NumberedHorsesTest(unittest.TestCase):
    def setUp(self):
        columns.WrongColumnsTest.setUp(self)
        rows = json.dumps([row for row, _ in ROWS])
        sql(columns.ADD.replace("'col' || o", "'num' || o"), rows=rows)
        sql(sport.NIGHT)
        self.state = [sql(q) for q in (BODIES, sport.RECORDS, STATE, LINES, columns.LINKS)]
        self.before = sql(MONEY)
        self.assertIn("Mocked, Kelly", sql("select string_agg(initcap(name), '|') from horsegpt_read.ent_horse"))
        sql(f"begin;\n{text(FILE)}\ncommit;")

    def test_every_word_stands_where_it_belongs(self):
        self.assertEqual(json.loads(sql(LINES)), [after for _, after in ROWS])
        self.assertEqual((sql(FIXED), sql(MONEY)), ("8", self.before))
        self.assertEqual(sql(KEYS + " and source_result_id like 'num%'"), "0")

    def test_the_pages_follow(self):
        people = "select string_agg(name, ', ' order by name) from horsegpt_read.ent_person where name ~* :'like'"
        horses = people.replace("ent_person", "ent_horse")
        self.assertEqual(sql(people, like="mock (trucker|peppy|yankee)|^[$]|^m(r|is)?s "), "")
        self.assertEqual(sql(horses, like="mocked|mcmock|mock (bush|emma)|^[$]|^[27][.]"), "")
        self.assertEqual(sql(people, like="mocked|mcmock|mock bush").upper(), "ANN LEE MCMOCK, KELLY MOCKED, MOCK BUSH")
        (run,) = call("horsegpt_results_for", "k", "rider", "barrel", "kelly mocked", 50, 0)
        self.assertEqual((run["horse"], run["time_sec"]), ("MOCK TRUCKER", 15.5))

    def test_no_page_shows_a_childs_age(self):
        self.assertEqual(sql("select count(*) from horsegpt_read.ent_person where name ~ '[(]17[)]'"), "0")
        self.assertEqual(sql("select count(*) from horsegpt_read.ent_horse where name ~ '[(]17[)]'"), "0")

    def test_a_second_night_changes_nothing(self):
        state = sql(STATE)
        sql(sport.NIGHT)
        self.assertEqual(sql(STATE), state)

    def test_nobody_outside_runs_the_repair(self):
        for role in ("anon", "authenticated", "service_role"):
            for name in ("mend_lines", "unmend_lines"):
                self.assertEqual(
                    sql(f"select has_function_privilege('{role}', 'records.{name}(text)', 'execute')"), "f"
                )

    def test_undo(self):
        sql(text(f"UNDO_{FILE}"))
        self.assertEqual([sql(q) for q in (BODIES, sport.RECORDS, STATE, LINES, columns.LINKS)], self.state)

    def test_undo_of_both(self):
        sql(text(f"UNDO_{FILE}"))
        sql(text(f"UNDO_{columns.FILE}"))
        self.assertEqual(sql("select to_regclass('records.columns_kept') is null"), "t")


if __name__ == "__main__":
    unittest.main(verbosity=2)
