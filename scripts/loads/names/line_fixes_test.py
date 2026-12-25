#!/usr/bin/env python3
"""A whole line saved as the rider's name is taken apart; what no rule reads stays, and the undo puts it all back.
Made-up rows on a scratch Postgres; the database is wiped first.
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 line_fixes_test.py"""

import json
import os
import unittest

from run_fixes_test import FILES, FOLDER
from scratch import build, sql

FILE = "20261224_records_12_lines.sql"
KEYS = ["rider_name", "horse_name", "time_sec", "payout", "points", "rider_member_id"]
EYRA = "SportEntry (Elite Youth Rodeo Association)"
# (source, the name as saved, what it should say); the last value is the whole row, None where the line says nothing
LINES = [
    ("WPRA", "--  Mock Ann   -  18.950 - $0.00", ["Mock Ann", None, 18.95, None, None, None]),
    (
        "WPRA",
        '--  Mock Bea "Mock Spark"  -  37.294 - $0.00 (5.00)',
        ["Mock Bea", "Mock Spark", 37.294, None, None, None],
    ),
    ("WPRA", "--  Mock Cat-Dee   -  0.000 - $10,000.00", ["Mock Cat-Dee", None, None, 10000, None, None]),
    ("WPRA", "--  Mock Eve   -  4,753.000 - $0.00", ["Mock Eve", None, None, None, None, None]),
    ("NBHA", "17810 Mock Fay", ["Mock Fay", None, None, None, None, "17810"]),
    ("IBRA", "C MIO3 62792 Mock Gil", ["Mock Gil", None, None, None, None, "62792"]),
    ("IBRA", "VA04 Mock O'Hay", ["Mock O'Hay", None, None, None, None, None]),
    ("IBRA", "agp 7758c9f/eons1 MOCK", ["agp 7758c9f/eons1 MOCK", None, None, None, None, None]),
    (EYRA, "Mock  (Mo) X6 Ivy", ["Mock (Mo) Ivy", None, None, None, None, None]),
    (EYRA, "Mock Jo X2 Ito", ["Mock Jo Ito", None, None, None, None, None]),
    ("IBRA", "B23288 Mock Ada", ["Mock Ada", None, None, None, None, None]),
    ("wpra.com_archive", "Mock Jo, Mock Fame, 14 ponits", ["Mock Jo", "Mock Fame", None, None, 14, None]),
    ("wpra.com_archive", "MOCK KAY ,16.57", ["MOCK KAY", None, 16.57, None, None, None]),
    ("SGP", "MOCK LEE 1/2/90 BBR 169 A@MOCK.TEST", ["MOCK LEE", None, None, None, None, "169"]),
    ("SGP", "DUMMY 1", ["DUMMY 1", None, None, None, None, None]),
    ("SGP Brasil", "MOCK MIA 2425", ["MOCK MIA", None, None, None, None, None]),
    ("SGP Brasil", "00000000000", [None, None, None, None, None, None]),
    ("SaddleBook", "110 4D", ["110 4D", None, None, None, None, None]),
    ("eBarrelRacing", "17810 Mock Ned", ["17810 Mock Ned", None, None, None, None, None]),
]
COLS = [
    "rider_name",
    "horse_name",
    "place",
    "class_name",
    "payout",
    "points",
    "division",
    "draw_order",
    "rider_hometown",
]
# source, columns as saved; what changes. Everything not named stays as it was
COLUMNS = [
    ("NBHA", {"rider_name": "Mock Pat", "horse_name": "Mock Dasher $", "payout": 20}, {"horse_name": "Mock Dasher"}),
    ("NBHA", {"horse_name": "Mock Zip $1,222.50"}, {"horse_name": "Mock Zip", "payout": 1222.5}),
    ("NBHA", {"rider_name": "17 Mock", "horse_name": "Mock Only"}, {}),
    (
        "BFA",
        {"place": "18 7 Mock Quin-Ray", "rider_name": "Mock Point TX MOCK FOR YOU"},
        {
            "place": "18",
            "draw_order": "7",
            "rider_name": "Mock Quin-Ray",
            "rider_hometown": "Mock Point TX",
            "horse_name": "MOCK FOR YOU",
        },
    ),
    ("BFA", {"place": "34 49", "rider_name": "Mock Rae"}, {"place": "34", "draw_order": "49"}),
    (
        "BFA",
        {"place": "9 23 Mock Abe", "rider_name": "Mock MD"},
        {"place": "9", "draw_order": "23", "rider_name": "Mock Abe", "rider_hometown": "Mock MD"},
    ),
    ("BFA", {"place": "18/19", "rider_name": "Mock Sue"}, {}),
    ("SaddleBook", {"place": "0 pts", "rider_name": "Mock Tia"}, {"place": None, "points": 0}),
    ("SaddleBook", {"place": "No Score", "rider_name": "Mock Tia"}, {}),
    ("NextGen", {"place": "3-4D", "rider_name": "MOCK UMA"}, {"place": "3", "division": "4D"}),
    ("IBRA", {"class_name": "Pos Rider Horse Time Class 400", "rider_name": "Mock Val"}, {"class_name": None}),
    ("IBRA", {"class_name": "Open 4D", "rider_name": "VA04 Mock Wes"}, {"rider_name": "Mock Wes"}),
]
ALL = """select json_object_agg(source_result_id, to_jsonb(r) - 'row_uuid' order by source_result_id)
from barrel_db.results r"""


@unittest.skipUnless(os.environ.get("NAMES_DB_URL"), "needs NAMES_DB_URL (a scratch database that may be wiped)")
class LineFixesTest(unittest.TestCase):
    def setUp(self):
        sql("drop schema if exists records cascade")
        build()
        sql(
            "alter table barrel_db.results add column if not exists points numeric, "
            "add column if not exists row_uuid uuid default gen_random_uuid()"
        )
        for file in [*FILES, FILE]:
            sql(f"begin;\n{(FOLDER / file).read_text()}\ncommit;")
        sql(
            """insert into barrel_db.results (source_platform, source_event_id, source_result_id, rider_name,
  rider_key)
            select x->>0, 'e', o, x->>1, records.barrel_key(x->>1)
            from json_array_elements(:'rows'::json) with ordinality a(x, o)""",
            rows=json.dumps(LINES),
        )
        self.before = sql(ALL)
        self.planned = sql("select records.plan_line_fixes()")

    def test_planning_changes_no_run(self):
        self.assertEqual(sql(ALL), self.before)
        self.assertEqual(self.planned, str(sum(said[0] != name for _, name, said in LINES)))

    def test_each_line_is_taken_apart(self):
        sql("select records.apply_run_fixes('line')")
        rows = json.loads(sql(ALL))
        for at, (_, name, said) in enumerate(LINES, 1):
            with self.subTest(name):
                self.assertEqual([rows[str(at)][k] for k in KEYS], said)
        self.assertEqual([rows["4"]["time_raw"], rows["1"]["rider_key"]], ["4,753.000", "mock ann"])

    def test_columns_that_hold_two_things_are_split(self):
        sql(
            """insert into barrel_db.results (source_platform, source_result_id, rider_name, horse_name, place,
  class_name, payout)
            select x->>0, 'c' || o, x->1->>'rider_name', x->1->>'horse_name', x->1->>'place',
  x->1->>'class_name', (x->1->>'payout')::numeric
            from json_array_elements(:'rows'::json) with ordinality a(x, o)""",
            rows=json.dumps(COLUMNS),
        )
        sql("select records.plan_line_fixes()")
        sql("select records.apply_run_fixes('line')")
        rows = json.loads(sql(ALL))
        for at, (_, was, now) in enumerate(COLUMNS, 1):
            with self.subTest(was):
                self.assertEqual({k: rows[f"c{at}"][k] for k in COLS}, {**dict.fromkeys(COLS), **was, **now})

    def test_a_value_we_hold_is_not_written_over(self):
        sql("update barrel_db.results set time_sec = 15.5, horse_name = 'Held' where source_result_id = '2'")
        sql("select records.plan_line_fixes()")
        sql("select records.apply_run_fixes('line')")
        row = json.loads(sql(ALL))["2"]
        self.assertEqual([row["time_sec"], row["horse_name"], row["rider_name"]], [15.5, "Held", "Mock Bea"])

    def test_planning_again_after_the_change_finds_nothing(self):
        sql("select records.apply_run_fixes('line')")
        self.assertEqual(sql("select records.plan_line_fixes()"), "0")

    def test_undo_puts_every_name_back(self):
        sql("select records.apply_run_fixes('line')")
        sql((FOLDER / f"UNDO_{FILE}").read_text())
        self.assertEqual(sql(ALL), self.before)
        self.assertEqual(sql("select to_regclass('records.line_rules') is null"), "t")


if __name__ == "__main__":
    unittest.main(verbosity=2)
