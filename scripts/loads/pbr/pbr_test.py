#!/usr/bin/env python3
"""Proves PBR's event labels, season choice and tables are read right, on made-up events.
Usage: python3 scripts/loads/pbr/pbr_test.py (no database or network needed)"""

import datetime
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import client
import load
import pull

DAY = datetime.date


class LabelTest(unittest.TestCase):
    def test_an_event_is_over_two_days_after_its_last_day(self):
        cases = {
            ("Dec 19-20 PBR SOMEWHERE", "2027", DAY(2026, 12, 25)): DAY(2026, 12, 22),
            ("Dec 31-01 Some Town", "2027", DAY(2026, 12, 25)): DAY(2027, 1, 3),
            ("Dec 30 PBR X", "2027", DAY(2027, 1, 4)): DAY(2027, 1, 1),
            ("Jun 20 PBR LONG AGO", "2026", DAY(2026, 12, 25)): DAY(2026, 6, 22),
            ("Aug 07-08 Team Night", "TC26", DAY(2026, 12, 25)): DAY(2026, 8, 10),
            ("Finals", "2027", DAY(2026, 12, 25)): None,
        }
        for (label, season, today), wanted in cases.items():
            self.assertEqual(client.over_on(label, season, today), wanted, label)

    def test_the_newest_seasons_of_each_kind_are_read(self):
        self.assertEqual(pull.newest(["2027", "2026", "2025", "EX25", "TC27", "TC26", "TC25"]),
                         ["2027", "2026", "TC27", "TC26"])


class RowsTest(unittest.TestCase):
    def test_two_tables_under_one_tab_keep_all_their_rows(self):
        table = {"tab": None, "rows": [{"Place": "1", "Rider": "Ann A", "Earnings": "$1,200.50"}]}
        event = {"ems_id": 1, "tables": [table, table], "source_url": "u", "pulled_at": "t"}
        got = list(load.result_rows(event))
        self.assertEqual([row[2] for row in got], [1, 2])
        self.assertEqual(got[0][load.ROW_COLS.index("earnings")], 1200.5)


if __name__ == "__main__":
    unittest.main()
