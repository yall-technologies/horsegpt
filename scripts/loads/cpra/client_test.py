#!/usr/bin/env python3
"""Proves Canadian Pro Rodeo's tables and yearly categories are read right, on made-up posts.
Usage: python3 scripts/loads/cpra/client_test.py (no database or network needed)"""

import sys
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).parent))
import client


def row(*cells):
    return "<tr>" + "".join(f"<td>{cell}</td>" for cell in cells) + "</tr>"


class CanadaTest(unittest.TestCase):
    def test_placings_carry_their_event_and_round(self):
        rows = [row("", "<strong>Barrel Racing</strong> Round 1", "", ""),
                row("1", "Ann A<br/>– Rex", "15.1", "$1,020.50"), row("", "", "", "")]
        got = list(client.result_rows(f"<table>{''.join(rows)}</table>"))
        self.assertEqual(got, [{"event": "Barrel Racing", "round": "Round 1", "place": "1", "contestant": "Ann A",
                                "stock": "Rex", "mark": "15.1", "money": "1020.50"}])

    def test_next_years_category_is_found_by_name(self):
        named = [{"id": 1, "name": "2027 Results"}, {"id": 2, "name": "2024 Draws"}, {"id": 3, "name": "Results"}]
        with mock.patch.object(client, "_get") as get:
            get.return_value.json.return_value = named
            self.assertEqual(client.results_categories(), [1])


if __name__ == "__main__":
    unittest.main()
