#!/usr/bin/env python3
"""Proves every site's runbook is good and its pull arguments fill in, new year included (no database needed).
Usage: python3 scripts/loads/pipeline/runbook_test.py"""

import datetime
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import runbook


class RunbookTest(unittest.TestCase):
    def test_every_site_is_good_and_its_arguments_fill_in(self):
        for site in runbook.sites():
            self.assertEqual(runbook.problems(site), [])
            self.assertFalse([a for a in runbook.load(site).args() if "{" in a])

    def test_an_unknown_name_is_refused(self):
        with self.assertRaises(KeyError):
            runbook.fill_args(["{nobody_fills_this}"])

    def test_january_still_reads_december(self):
        args = ["{year}", "{since_year}"]
        self.assertEqual(runbook.fill_args(args, 30, datetime.date(2027, 1, 5)), ["2027", "2026"])
        self.assertEqual(runbook.fill_args(args, 30, datetime.date(2027, 6, 5)), ["2027"])


if __name__ == "__main__":
    unittest.main()
