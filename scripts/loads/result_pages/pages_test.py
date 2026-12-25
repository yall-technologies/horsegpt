#!/usr/bin/env python3
"""Every way the site's offices title a results table ends in the same columns. Made-up people and horses."""

import unittest

import bbr
import ebr
import read


def page(*tables):
    """A page with these tables; the first row of each is its headings."""
    cells = ("".join(f"<tr>{''.join(f'<td>{c}</td>' for c in row)}</tr>" for row in t) for t in tables)
    return '<body class="postid-77">' + "".join(f"<table>{c}</table>" for c in cells)


def first(headings, *cells):
    """The first row read from a table with these headings."""
    rows, unread = ebr.results(page([headings.split("|"), cells, cells]))
    if unread:
        raise AssertionError(unread)
    return {k: v for k, v in rows[0].items() if k not in ("table", "row", "kind")}


class EbrTest(unittest.TestCase):
    def test_class_and_division_are_kept(self):
        got = first(
            "ID|EVENT|D|PL|RIDER|HORSE|TIME|PAY|DRAW",
            "1",
            "Open",
            "1D",
            "1st",
            "Mock Rider",
            "Mock Horse",
            "14.804",
            "2,500.00",
            "9",
        )
        want = {"class": "Open", "division": "1D", "place": "1st", "rider": "Mock Rider", "horse": "Mock Horse"}
        self.assertEqual(
            got, {**want, "row_id": "1", "time": "14.804", "money": "2,500.00", "draw": "9", "seconds": "14.804"}
        )

    def test_a_horse_typed_under_rider_is_a_horse(self):
        got = first(
            "Event|D|PL|Name|Rider|Time|Pay|DRW", "Youth", "1D", "1", "Mock Rider", "Mock Horse", "17.256", "267", "4"
        )
        self.assertEqual((got["rider"], got["horse"]), ("Mock Rider", "Mock Horse"))

    def test_names_in_two_cells_are_joined(self):
        self.assertEqual(
            first(
                "Day-Event|Div|Pl|First|Last Name|Horse|Time|$",
                "Sat. Open",
                "1D",
                "1",
                "Mock",
                "Rider",
                "",
                "17.8",
                "5",
            )["rider"],
            "Mock Rider",
        )
        self.assertEqual(
            first("Div|Pl|Rider Name||Horse|Time|$ Won", "1D", "1", "MOCK", "RIDER", "SPARK", "15.933", "4")["rider"],
            "MOCK RIDER",
        )

    def test_division_and_place_in_one_cell_are_split(self):
        got = first(
            "Class Day|Div-Place|Draw|First Name|Last Name|HORSE|TIME|$",
            "Open Fri.",
            "1D-12",
            "7",
            "Mock",
            "Rider",
            "Spark",
            "15.099",
            "4",
        )
        self.assertEqual((got["division"], got["place"], got["class"]), ("1D", "12", "Open Fri."))

    def test_no_time_keeps_what_was_typed(self):
        got = first("D|PL|RIDER|HORSE|TIME|$", "NT", "N/T", "Mock Rider", "Spark", "NT", "")
        self.assertEqual((got["time"], got["seconds"]), ("NT", None))

    def test_a_first_place_with_money_is_not_a_heading(self):
        rows, _ = ebr.results(
            page(["D|PL|RIDER|HORSE|TIME|$".split("|"), *[["1D", "1st", "Mock Rider", "Spark", "15.1", "$94.50"]] * 2])
        )
        self.assertEqual(len(rows), 2)

    def test_headings_typed_again_and_totals_are_not_runs(self):
        head = "D|PL|RIDER|HORSE|TIME|$".split("|")
        rows, _ = ebr.results(
            page(
                [
                    [""] * 6,
                    head,
                    head,
                    ["1D", "1", "Mock Rider", "Spark", "15.1", "9"],
                    ["", "", "", "Total Payout", "", "$9"],
                ]
            )
        )
        self.assertEqual([r["rider"] for r in rows], ["Mock Rider"])

    def test_a_table_we_cannot_read_is_reported_not_guessed(self):
        rows, unread = ebr.results(
            page([["Rider Short Go", "Time", "Rider Avg", "Time"], *[["1. A B", "20.5", "1. C D", "67.5"]] * 3])
        )
        self.assertEqual((rows, unread[0]["rows"]), ([], 4))

    def test_a_draw_list_is_not_a_run(self):
        rows, _ = ebr.results(page([["DAY", "DRW", "RIDER", "HORSE"], *[["Sat", "4", "Mock Rider", "Spark"]] * 3]))
        self.assertEqual({r["kind"] for r in rows}, {"draw"})

    def test_the_page_number(self):
        self.assertEqual(ebr.post_id(page()), "77")


class LineTest(unittest.TestCase):
    def test_a_place_is_a_number_and_a_word_is_the_reason(self):
        said = [read.line(1, {"place": p}) for p in ("1st", "22ND", "3", "N/T", "")]
        self.assertEqual([r["place"] for r in said], ["1", "22", "3", None, None])
        self.assertEqual(said[3]["time_raw"], "N/T")


class BbrTest(unittest.TestCase):
    HEAD = "Contestant|Hometown|Horse Name|BBR No.|Time|Contestant Points|Horse Points|Amt Won".split("|")

    def test_every_column_of_a_futurity_lands_in_its_place(self):
        rows = bbr.results(
            page(
                [
                    self.HEAD,
                    ["1-D Results"],
                    ["Mock Rider", "Mocktown, KY", "Mock Horse", "11513", "14.611", "40.00", "38.00", "$2,679.00"],
                    ["Penalties, No Times & 3+ Second Results"],
                    ["** Non Member **", "", "** Not Nominated **", "0", "21.786", "0.00", "27.00", ""],
                ]
            )
        )
        want = {"rider": "Mock Rider", "home": "Mocktown, KY", "horse": "Mock Horse", "member": "11513", "place": "1"}
        want |= {"seconds": "14.611", "points": "40.00", "horse_points": "38.00", "money": "2679.00", "division": "1D"}
        self.assertEqual(rows[0], {"row": 1, **want})
        self.assertEqual(
            rows[1],
            {"row": 2, "seconds": "21.786", "points": "0.00", "horse_points": "27.00", "place": None, "division": None},
        )


if __name__ == "__main__":
    unittest.main()
