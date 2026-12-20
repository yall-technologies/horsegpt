#!/usr/bin/env python3
"""Proves row_filter.build only lets allow-listed JSON through (no database needed).
Usage: python3 scripts/loaders/pipeline/row_filter_test.py"""

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import row_filter

COLS = {"start_id", "class_name", "rider_name", "pulled_at"}
GOOD = (
    '[{"op": "not_match", "column": "class_name", "value": "standings"},'
    ' {"op": "not_in_set", "column": "start_id", "set": "equipe_team_starts"}]'
)


class BuildTest(unittest.TestCase):
    def test_empty_means_all_rows(self):
        self.assertEqual(row_filter.build(None, COLS), ("true", {}))

    def test_good_filter_uses_only_variables(self):
        sql, params = row_filter.build(GOOD, COLS)
        self.assertNotIn("standings", sql)
        self.assertNotIn("class_name", sql)
        self.assertEqual(params["rf_v0"], "standings")
        self.assertEqual((params["rf_s1"], params["rf_t1"]), ("raw", "equipe_team_members"))

    def test_refusals(self):
        bad = [
            "true); select 1; --",
            "true; \\! touch /tmp/x",
            '[{"op": "not_match", "column": "class_name", "value": "a\\nb"}]',
            '[{"op": "not_match", "column": "nope", "value": "a"}]',
            '[{"op": "drop", "column": "class_name", "value": "a"}]',
            '[{"op": "not_in_set", "column": "start_id", "set": "pg_authid"}]',
            '[{"op": "not_match", "column": "class_name", "value": 5}]',
            '{"op": "not_match"}',
            "[1]",
        ]
        for raw in bad:
            with self.subTest(raw=raw), self.assertRaises(ValueError):
                row_filter.build(raw, COLS)


if __name__ == "__main__":
    unittest.main()
