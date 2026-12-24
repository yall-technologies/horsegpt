#!/usr/bin/env python3
"""A long table comes back whole or not at all. Made-up people and horses."""

import html
import json
import unittest

import ebr
import whole

SETTINGS = html.escape(json.dumps({"dataTableParams": {"columnDefs": [{"name": n} for n in ("event", "rider")]}}))
ROW = "<tr><td>Open</td><td>Mock Ann</td><td>Mock Spark</td><td>15.1</td></tr>"
PAGE = f"""<body class="postid-7"><input id="table_1_desc" value="{SETTINGS}">
<input name="wdtNonceFrontendServerSide_26" value="abc">
<table data-described-by='table_1_desc' data-wpdatatable_id="26"><thead><tr><th>Event</th><th>Rider</th><th>Horse</th>
<th>Time</th></tr></thead><tbody>{ROW}</tbody></table>"""
FULL = [["Open", "Mock Ann", "Mock Spark", "15.1"], ["Youth", "Mock Bea", None, "15.2"]]


def answer(rows, total):
    return lambda *ask: json.dumps({"recordsTotal": str(total), "data": rows})


class WholeTest(unittest.TestCase):
    def test_the_rows_behind_the_click_are_read_too(self):
        rows, unread = ebr.results(whole.whole(PAGE, answer(FULL, 2)))
        self.assertEqual([r["rider"] for r in rows], ["Mock Ann", "Mock Bea"])
        self.assertEqual(unread, [])

    def test_it_asks_for_every_row_of_that_table(self):
        asked = []
        whole.whole(PAGE, lambda *ask: asked.append(ask) or answer(FULL, 2)())
        url, params, form = asked[0]
        self.assertEqual((url, params["table_id"], form["length"], form["wdtNonce"]), (whole.ASK, "26", -1, "abc"))
        self.assertEqual(form["columns[1][name]"], "rider")

    def test_half_a_show_is_refused(self):
        for rows, total in ((FULL, 3), ([], 0)):
            with self.assertRaises(ValueError):
                whole.whole(PAGE, answer(rows, total))

    def test_a_short_page_is_left_alone(self):
        self.assertEqual(whole.whole("<table></table>", None), "<table></table>")


if __name__ == "__main__":
    unittest.main()
