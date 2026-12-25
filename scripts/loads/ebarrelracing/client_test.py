#!/usr/bin/env python3
"""Proves eBarrelRacing's tables, titles and still-changing posts are read right, on made-up shows.
Usage: python3 scripts/loads/ebarrelracing/client_test.py (no database or network needed)"""

import datetime
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import client
import money
import settled

DAY = datetime.date


def table(*rows):
    return "<table>" + "".join("<tr>" + "".join(f"<td>{c}</td>" for c in r) + "</tr>" for r in rows) + "</table>"


class TableTest(unittest.TestCase):
    def test_columns_are_read_by_title_and_the_total_is_left_out(self):
        heads = ["CLASS", "D", "PL", "NAME", "HORSE", "Time", "MONEY", "Draw #"]
        got = client.runs(table(heads, heads, ["OPEN", "1D", "1", "Ann A", "Bay &amp; Go", "15.1", "$1,020", "7"],
                                ["", "", "", "", "", "", "$ 1,020", ""]))
        self.assertEqual(len(got), 1)
        self.assertEqual((got[0]["rider_name"], got[0]["horse_name"], got[0]["draw"]), ("Ann A", "Bay & Go", "7"))
        self.assertEqual(money.amount(got[0]["pay"]), 1020)

    def test_an_unknown_column_stops_the_show(self):
        with self.assertRaises(ValueError):
            client.runs(table(["CLASS", "SURPRISE"], ["OPEN", "x"]))

    def test_a_sheet_with_both_name_and_rider_stops_the_show(self):
        with self.assertRaises(ValueError):
            client.runs(table(["CLASS", "NAME", "RIDER"], ["OPEN", "Ann A", "Bay"]))

    def test_a_post_without_a_table_has_no_runs(self):
        self.assertEqual(client.runs("<p>Results on the live sheet</p>"), [])


class DatesTest(unittest.TestCase):
    def test_titles(self):
        cases = {
            ("Fall Race Nov 8, 2026 Results", "2026-11-07"): (DAY(2026, 11, 8), None),
            ("Classic Nov 28 \u2013 29, 2026 Results", "2026-11-26"): (DAY(2026, 11, 28), DAY(2026, 11, 29)),
            ("Summer July 31-Aug 3 Results", "2026-07-29"): (DAY(2026, 7, 31), DAY(2026, 8, 3)),
            ("Your Shot April 25, 2025 Results", "2026-04-25"): (DAY(2026, 4, 25), None),
            ("New Year Dec 31 - Jan 1", "2026-12-30"): (DAY(2026, 12, 31), DAY(2027, 1, 1)),
            ("Madness 11-2-2026", "2026-11-01"): (DAY(2026, 11, 2), None),
            ("Series Race 4 2026 Results", "2026-11-03"): (None, None),
        }
        for (title, posted), wanted in cases.items():
            self.assertEqual(client.dates(title, posted), wanted, title)


class SettledTest(unittest.TestCase):
    def test_a_post_waits_two_days_and_is_read_again_when_changed_since(self):
        now, held = (datetime.datetime(2026, 1, day, tzinfo=datetime.UTC) for day in (10, 5))
        for changed, read_at, wanted in (("09", None, False), ("07", None, True), ("07", held, True),
                                         ("04", held, False), ("09", held, False)):
            self.assertEqual(settled.post_wanted(f"2026-01-{changed}T00:00:00Z", read_at, now), wanted, changed)


if __name__ == "__main__":
    unittest.main()
