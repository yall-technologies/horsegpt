"""Read a made-up show page in the shape Better Barrel Races uses."""

import unittest

import load
import parse

URL = "https://example.test/shows/details/901"
PAGE = """<h3>BBR Show Details</h3>
<h4 class="alert alert-danger">Mock &amp; Sample Classic<br />Sep 29-Oct 1, 2023
<br />Mock Town, TX<br /></h4>
<table><tbody><tr><td>Added Money:&nbsp;</td><td>{added}</td></tr>
<tr><td>Approved Race(s):&nbsp;</td><td><a href="/shows/results/1">Friday Results</a></td></tr>
<tr><td>&nbsp;</td><td>Open Results</td></tr>
<tr><td valign="top">Event Info:&nbsp;</td><td>Open at 5pm;<br />
Youth at 6pm.</td></tr><tr><td>Facility:&nbsp;</td><td>Sample Arena</td></tr>
<tr><td valign="top"></td><td>1 Sample St.<br />Mock Town, TX  70000<br />
<a href="https://www.google.com/maps?q=x" target="_blank">View on map</a></td></tr>
<tr><td valign="top">Producer:&nbsp;</td><td>{company}<br />Pat Mock<br />PO Box 1<br />Mock Town, TX</td></tr>
<tr><td valign="top">Contact Info:&nbsp;</td><td>Phone: 555-010-0100<br />Alt Phone: <br />
E-Mail: <a href="mailto:x@example.test">x@example.test</a>
<br />Website: <a href="http://example.test">example.test<a /></td></tr></tbody></table><p>Not this</p>"""


def show(added="$12,000.00", company="Sample Producers"):
    return parse.show(PAGE.format(added=added, company=company), URL)


class ParseTest(unittest.TestCase):
    def test_the_facts_of_a_show(self):
        got = show()
        want = {
            "event_id": "bbr-901",
            "name": "Mock & Sample Classic",
            "start_date": "2023-09-29",
            "end_date": "2023-10-01",
            "city": "Mock Town",
            "state": "TX",
            "venue": "Sample Arena",
            "address": "1 Sample St., Mock Town, TX 70000",
            "producer": "Sample Producers",
            "producer_person": "Pat Mock",
            "producer_address": "PO Box 1, Mock Town, TX",
            "phone": "555-010-0100",
            "alt_phone": None,
            "email": "x@example.test",
            "website": "example.test",
            "added_money": "$12,000.00",
            "event_info": "Open at 5pm;\nYouth at 6pm.",
        }
        self.assertEqual({k: got[k] for k in want}, want)

    def test_nothing_added_and_no_company(self):
        got = show("$0.00", "")
        self.assertEqual((got["added_money"], got["producer"], got["producer_person"]), (None, "Pat Mock", "Pat Mock"))
        self.assertIsNone(parse.show("<h1>Page not found</h1>", URL))

    def test_a_number_no_show_has(self):
        self.assertIsNone(parse.show('<h4 class="alert"><br />Jan 1, 1970<br />, <br /></h4><table></table>', URL))
        no_address = PAGE.replace("1 Sample St.<br />Mock Town, TX  70000<br />", "Location Address not Available")
        self.assertIsNone(parse.show(no_address.format(added="", company="A"), URL)["address"])

    def test_every_way_a_date_is_written(self):
        for words, first, last in (
            ("Oct 21, 2023", "2023-10-21", "2023-10-21"),
            ("Aug 19-20, 2023", "2023-08-19", "2023-08-20"),
            ("Dec 30-Jan 1, 2024", "2023-12-30", "2024-01-01"),
            ("Dec 30, 2023-Jan 1, 2024", "2023-12-30", "2024-01-01"),
            ("To be announced", None, None),
        ):
            self.assertEqual(parse.dates(words), (first, last), words)

    def test_the_sql_updates_a_show_already_held(self):
        out = load.insert([show()])
        self.assertIn("'Mock & Sample Classic'", out)
        self.assertIn("on conflict (event_id) do update set name = excluded.name", out)


if __name__ == "__main__":
    unittest.main()
