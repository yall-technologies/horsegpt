#!/usr/bin/env python3
"""A run is put right from its own page only on proof, everything it was is kept, and the undo puts it back.
Made-up pages and rows on a scratch Postgres; the database is wiped first.
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 run_fixes_test.py"""

import json
import os
import sys
import unittest

from scratch import HERE, ROOT, build, sql

sys.path.insert(0, str(HERE.parent / "result_pages"))
import load
import read

FOLDER = ROOT / "yalls-backend"
FILES = ["20261219_records_1_registry.sql", "20261224_records_8_results.sql", "20261224_records_9_pages.sql"]
ADD = """insert into barrel_db.results (source_platform, source_event_id, source_result_id, rider_name, rider_key,
  horse_name, horse_key, place, time_sec, time_raw, payout, points, run_type, class_name, rider_native_id)
select platform, 'e', id, rider, records.barrel_key(rider), horse, records.barrel_key(horse), place, t, t::text, pay,
  points, kind, class, native
from json_to_recordset(:'rows') x(platform text, id text, rider text, horse text, place text, t numeric,
  pay numeric, points numeric, kind text, class text, native text)"""
ALL = """select json_object_agg(source_result_id, to_jsonb(r) - 'row_uuid' order by source_result_id)
from barrel_db.results r"""
EBR = [
    ["Event", "D", "PL", "RIDER", "HORSE", "TIME", "PAY"],
    ["Open", "1D", "1st", "Mock Ann", "Mock Spark", "15.1", "$94.50"],
    ["Youth", "2D", "1st", "Mock Bea", "Mock Dot", "15.9", ""],
    ["Youth", "2D", "2nd", "Mock Added", "Mock New", "16.0", ""],
    ["Poles", "3D", "4th", "Mock Cat", "Mock Ink", "21.5", "12"],
    ["Open", "1D", "5th", "Mock Fay", "Mock Sky", "17.7", "3"],
    ["Open", "1D", "6th", "Mock Added", "Mock Other", "17.8", ""],
    ["Open", "2D", "7th", "Mock Gil", "Mock Fog", "18.2", "4"],
]
SWAPPED = [
    ["Event", "D", "PL", "Name", "Rider", "Time", "Pay"],
    *[["Open", "1D", str(n), f"Mock Dee{n}", f"Mock Horse{n}", f"17.{n}", "9"] for n in (1, 2)],
]
FUTURITY = [
    ["Contestant", "Hometown", "Horse Name", "BBR No.", "Time", "Contestant Points", "Horse Points", "Amt Won"],
    ["1-D Results"],
    ["Mock Eve", "Mocktown, KY", "Mock Fame", "11513", "14.611", "40.00", "38.00", "$2,679.00"],
    ["** Non Member **", "", "Mock Gem", "0", "14.9", "0.00", "37.00", ""],
]
HELD = [
    {
        "platform": "eBarrelRacing",
        "id": "ebr-1-r00001",
        "rider": "MOCK ANN",
        "horse": "Mock Spark",
        "place": "1",
        "t": 15.1,
        "kind": "draw",
    },
    {
        "platform": "eBarrelRacing",
        "id": "ebr-1-r00002",
        "rider": "Mock Bea",
        "horse": "Mock Dot",
        "place": "1",
        "t": 15.9,
        "kind": "run",
        "pay": 5,
    },
    {
        "platform": "eBarrelRacing",
        "id": "ebr-1-r00003",
        "rider": "Mock Cat",
        "horse": "Mock Ink",
        "place": "4",
        "t": 21.5,
        "kind": "run",
    },
    {
        "platform": "eBarrelRacing",
        "id": "ebr-1-r00009",
        "rider": "Mock Nobody",
        "horse": "Mock Ghost",
        "place": "9",
        "t": 19.9,
        "kind": "run",
    },
    {
        "platform": "eBarrelRacing",
        "id": "ebr-1-r00005",
        "rider": "Mock",
        "horse": "Mock Sky",
        "place": "5",
        "t": 17.7,
        "kind": "draw",
    },
    {"platform": "eBarrelRacing", "id": "ebr-1-r00006", "rider": "Mock Gil", "horse": "Mock Fog", "kind": "draw"},
    {
        "platform": "eBarrelRacing",
        "id": "ebr-2-r00001",
        "rider": "Mock Horse1",
        "place": "1",
        "t": 17.1,
        "kind": "run",
        "pay": 9,
    },
    {
        "platform": "BBR",
        "id": "bbr-7-88-r0001",
        "rider": "Mock Eve",
        "native": "Mock Fame",
        "t": 11513,
        "pay": 40,
        "points": 14.9,
        "kind": "placing",
        "class": "4 YO Futurity",
    },
    {
        "platform": "BBR",
        "id": "bbr-7-88-r0002",
        "rider": "** Non Member **",
        "native": "Mock Gem",
        "t": 0,
        "pay": 0,
        "points": 14.6,
        "kind": "placing",
        "class": "4 YO Futurity",
    },
]


def html(post, table):
    rows = "".join(f"<tr>{''.join(f'<td>{c}</td>' for c in row)}</tr>" for row in table)
    return f'<body class="postid-{post}"><table>{rows}</table></body>'


def start():
    """A wiped database with the runs we hold, the pages loaded and the fixes planned: (runs as they were, how many)."""
    sql("drop schema if exists records cascade")
    build()
    sql(
        "alter table barrel_db.results add column if not exists points numeric, "
        "add column if not exists row_uuid uuid default gen_random_uuid()"
    )
    for file in FILES:
        sql(f"begin;\n{(FOLDER / file).read_text()}\ncommit;")
    sql(ADD, rows=json.dumps(HELD))
    before = sql(ALL)
    pages = [
        ("ebr", "https://mock/1/", html(1, EBR)),
        ("ebr", "https://mock/2/", html(2, SWAPPED)),
        ("bbr", "https://mock/88", html(0, FUTURITY)),
    ]
    for source, url, text in pages * 2:  # reading a page again changes nothing
        sql("\n".join(load.sql(*read.page(source, url, text))))
    return before, [sql(f"select records.plan_run_fixes('{s}')") for s in ("ebr", "bbr")]


@unittest.skipUnless(os.environ.get("NAMES_DB_URL"), "needs NAMES_DB_URL (a scratch database that may be wiped)")
class RunFixesTest(unittest.TestCase):
    def setUp(self):
        self.before, self.planned = start()

    def fixed(self):
        for source in ("ebr", "bbr"):
            sql(f"select records.apply_run_fixes('{source}')")
        return json.loads(sql(ALL))

    def test_planning_changes_no_run(self):
        self.assertEqual(self.planned, ["6", "2"])
        self.assertEqual(sql(ALL), self.before)

    def test_the_page_fills_what_we_missed_and_keeps_what_we_had(self):
        rows = self.fixed()
        ann, bea = rows["ebr-1-r00001"], rows["ebr-1-r00002"]
        self.assertEqual(
            [ann[k] for k in ("class_name", "division", "payout", "run_type", "rider_name")],
            ["Open", "1D", 94.5, "run", "MOCK ANN"],
        )
        self.assertEqual([bea[k] for k in ("class_name", "division", "payout", "place")], ["Youth", "2D", 5, "1"])

    def test_a_run_whose_line_moved_is_found_by_what_it_says(self):
        self.assertEqual(self.fixed()["ebr-1-r00003"]["class_name"], "Poles")

    def test_a_first_name_becomes_the_full_name(self):
        row = self.fixed()["ebr-1-r00005"]
        self.assertEqual([row[k] for k in ("rider_name", "rider_key", "payout")], ["Mock Fay", "mock fay", 3])

    def test_a_moved_line_without_a_time_is_found_by_rider_and_horse(self):
        row = self.fixed()["ebr-1-r00006"]
        self.assertEqual([row[k] for k in ("time_sec", "division", "place", "run_type")], [18.2, "2D", "7th", "run"])

    def test_no_proof_no_change(self):
        self.assertEqual(self.fixed()["ebr-1-r00009"], json.loads(self.before)["ebr-1-r00009"])

    def test_a_horse_saved_as_the_rider_goes_back_to_horse(self):
        row = self.fixed()["ebr-2-r00001"]
        self.assertEqual(
            [row[k] for k in ("rider_name", "rider_key", "horse_name", "horse_key")],
            ["Mock Dee1", "mock dee1", "Mock Horse1", "mock horse1"],
        )

    def test_futurity_columns_go_back_to_their_places(self):
        rows = self.fixed()
        eve, guest = rows["bbr-7-88-r0001"], rows["bbr-7-88-r0002"]
        want = {
            "horse_name": "Mock Fame",
            "time_sec": 14.611,
            "payout": 2679,
            "points": 40,
            "horse_points": 38,
            "division": "1D",
            "place": "1",
        }
        want |= {"rider_member_id": "11513", "class_name": "4 YO Futurity", "rider_hometown": "Mocktown, KY"}
        self.assertEqual({k: eve[k] for k in want}, want)
        self.assertEqual(
            [guest[k] for k in ("rider_name", "horse_name", "payout", "rider_member_id")],
            [None, "Mock Gem", None, None],
        )

    def test_undo_puts_every_run_back(self):
        self.fixed()
        sql("select records.undo_run_fixes('ebr'), records.undo_run_fixes('bbr')")
        self.assertEqual(sql(ALL), self.before)
        self.fixed()
        sql((FOLDER / f"UNDO_{FILES[-1]}").read_text())
        gone = {"division", "go_round", "horse_points"}
        before = {k: {c: v for c, v in r.items() if c not in gone} for k, r in json.loads(self.before).items()}
        self.assertEqual(json.loads(sql(ALL)), before)


if __name__ == "__main__":
    unittest.main(verbosity=2)
