#!/usr/bin/env python3
"""Proves Stockyard's show pages are read right, on made-up shows.
Usage: python3 scripts/loads/stockyard/client_test.py (no database or network needed)"""

import datetime
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import client

DAY = datetime.date
TODAY = DAY(2026, 12, 25)


def page(*rows, days="Nov 20-21, 2026"):
    lines = "".join("<tr>" + "".join(f"<td>{cell}</td>" for cell in row) + "</tr>" for row in rows)
    return (f"<p>{days} · Barrel Racing</p><h1>A Show</h1><p>Town, NC · The Barn</p><label>Show</label>"
            f'<div data-res="open"><h2>Open</h2><h3>1D</h3><span>pool $9</span><table>{lines}</table></div>')


class ShowTest(unittest.TestCase):
    def test_a_show_with_its_placings(self):
        got = client.read(page(["1", "Ann A / Go &amp; Go", "15.1", "$641"], ["2", "Bo B", "15.2", "-"],
                               ["SCR", "Cy C / Rex"]), TODAY)
        self.assertEqual((got["event_name"], got["start_date"], got["end_date"], got["place"], got["venue"]),
                         ("A Show", DAY(2026, 11, 20), DAY(2026, 11, 21), "Town, NC", "The Barn"))
        self.assertEqual([(r["place"], r["rider_name"], r["horse_name"], r["time_raw"]) for r in got["rows"]],
                         [("1", "Ann A", "Go & Go", "15.1"), ("2", "Bo B", None, "15.2"), ("SCR", "Cy C", "Rex", None)])
        self.assertEqual({(r["class_name"], r["division"]) for r in got["rows"]}, {("Open", "1D")})

    def test_a_row_of_another_shape_stops_the_show(self):
        with self.assertRaises(ValueError):
            client.read(page(["1", "Ann A / Go", "15.1", "$641", "new"]), TODAY)

    def test_days(self):
        cases = {"Mar 25, 2027": (DAY(2027, 3, 25),) * 2, "Oct 31-Nov 1, 2026": (DAY(2026, 10, 31), DAY(2026, 11, 1)),
                 "Oct 18": (DAY(2026, 10, 18),) * 2, "Soon": (None, None)}
        for words, wanted in cases.items():
            self.assertEqual(client.dates(f"{words} · Barrel Racing", TODAY), wanted, words)


if __name__ == "__main__":
    unittest.main()
