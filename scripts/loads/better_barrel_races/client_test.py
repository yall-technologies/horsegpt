#!/usr/bin/env python3
"""Proves Better Barrel Races' pages are read right, on made-up shows.
Usage: python3 scripts/loads/better_barrel_races/client_test.py (no database or network needed)"""

import contextlib
import datetime
import io
import sys
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).parent))
import client
import money
import pull
import settled

DAY = datetime.date
HEADS = "".join(f"<th>{head}</th>" for head in list(client.COLUMNS)[:6])


def page(*rows, heads=HEADS):
    return f"<h3>BBR Show Results</h3><h4>A show</h4><table><thead><tr>{heads}</tr></thead>{''.join(rows)}</table>"


def placing(*cells):
    return "<tr>" + "".join(f"<td>{cell}</td>" for cell in cells) + "</tr>"


class ClassTest(unittest.TestCase):
    def test_placings_carry_their_division(self):
        got = client.rows(page(
            '<tr><td colspan="8" class="division-header">1-D Results</td></tr>',
            placing('<a href="/members/details/1">Ann A</a>', "Town, TX", "1", "15.1", "25.00", "$1,052.50"),
            '<tr><td colspan="8" class="division-header">2-D Results</td></tr>',
            placing("Bo &amp; Co", "", "2", "99.999", "0.00", "")))
        self.assertEqual([(r["division"], r["rider_name"], r["time_raw"]) for r in got],
                         [("1-D", "Ann A", "15.1"), ("2-D", "Bo & Co", "99.999")])
        self.assertEqual([money.number(r["pay"]) for r in got], [1052.5, None])

    def test_a_class_scored_by_horse_keeps_the_horse(self):
        heads = "".join(f"<th>{h}</th>" for h in ("Contestant Name", "Horse Name", "Contestant Points", "Horse Points"))
        got = client.rows(page(placing("Ann A", "Fast One", "12", "8"), heads=heads))
        self.assertEqual([(r["horse_name"], r["points"], r["horse_points"]) for r in got], [("Fast One", "12", "8")])

    def test_a_changed_page_stops_the_class(self):
        for changed in (page(heads=HEADS + "<th>New</th>"), page(placing("Ann A", "15.1")), "<p>Sorry</p>"):
            with self.assertRaises(ValueError):
                client.rows(changed)

    def test_money_that_is_no_amount_stops_the_load(self):
        with self.assertRaises(ValueError):
            money.number("Buckle")


class ShowTest(unittest.TestCase):
    def test_days(self):
        cases = {
            "Dec 1, 2026": (DAY(2026, 12, 1), None),
            "Oct 30-Nov 1, 2026": (DAY(2026, 10, 30), DAY(2026, 11, 1)),
            "Nov 7-8, 2026": (DAY(2026, 11, 7), DAY(2026, 11, 8)),
            "Dec 30-Jan 1, 2027": (DAY(2026, 12, 30), DAY(2027, 1, 1)),
            "To be announced": (None, None),
        }
        for words, wanted in cases.items():
            self.assertEqual(settled.dates(words), wanted, words)

    def test_every_show_on_the_list_is_read(self):
        line = ('<tr><td>Oct 30-Nov 1, 2026</td><td><a href="https://b.com/shows/details/{n}">A Bash </a>{icon}</td>'
                "<td>Town, IL</td></tr>")
        page = line.format(n=1, icon="") + line.format(n=2, icon='<img src="/x.png" align="right" />')
        self.assertEqual([(s["show_id"], s["name"]) for s in client.read_shows(page)], [(1, "A Bash"), (2, "A Bash")])
        with self.assertRaises(ValueError):
            client.read_shows(page + line.format(n=3, icon="<b>new</b>"))

    def test_only_classes_with_results_are_listed(self):
        shown = 'x<a href="https://b.com/shows/results/7">Open 5D Results</a></td><td>Youth</td>'
        with mock.patch.object(client, "get", return_value=shown):
            self.assertEqual(client.list_classes(1), [(7, "Open 5D Results")])

    def test_a_class_the_site_fails_on_is_passed_over(self):
        def class_rows(_):
            raise OSError("500 Server Error")
        with contextlib.redirect_stderr(io.StringIO()) as said:
            self.assertIsNone(pull.attempt(class_rows, 7))
        self.assertIn("skip class_rows 7", said.getvalue())

    def test_a_show_waits_until_two_days_after_its_last_day(self):
        show = {"show_id": 1, "dates": "", "start_date": DAY(2026, 11, 6), "end_date": DAY(2026, 11, 8)}
        self.assertFalse(pull.is_over(show, DAY(2026, 11, 9)))
        self.assertTrue(pull.is_over(show, DAY(2026, 11, 10)))
        self.assertFalse(pull.is_over({**show, "start_date": None, "end_date": None}, DAY(2026, 11, 10)))


if __name__ == "__main__":
    unittest.main()
