#!/usr/bin/env python3
"""Proves a table with a column we don't know, or two that mean the same, is stopped.
Usage: python3 scripts/loads/pipeline/columns_test.py (no database or network needed)"""

import unittest

import columns

KNOWN = {"NAME": "rider_name", "RIDER": "rider_name", "HORSE": "horse_name", "ID": None}


class ColumnsTest(unittest.TestCase):
    def test_titles_become_our_names(self):
        names = columns.named(["NAME", "ID", "HORSE"], KNOWN)
        self.assertEqual(columns.record(names, ["Ann A", "7", ""], strict=True),
                         {"rider_name": "Ann A", "horse_name": None})

    def test_an_unknown_title_and_two_for_one_name_stop_the_table(self):
        for titles in (["NAME", "SURPRISE"], ["NAME", "RIDER"]):
            with self.assertRaises(ValueError):
                columns.named(titles, KNOWN)


if __name__ == "__main__":
    unittest.main()
