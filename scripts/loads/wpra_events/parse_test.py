"""Read made-up event blocks in the shape WPRA's schedule page uses."""

import unittest

import parse

URL = "https://example.test/schedule/?year=2026"
JACKPOT = """<div class="rodeo" id="rodeo901" data-search="x"><strong>Mock Town, TX 11/28/2026 - 11/29/2026</strong>
<span class="status approved">Approved</span><br><ul class="approvals"><li>Co-Approved Barrel Race</li></ul>
<span class="rodeo-name">Mock &amp; Sample Fest</span><br/>
Producer Name: Sample Producers - Jackpot<br/>
Producer Phone: (555) 010-0100<br/>Arena: Sample Arena<br>Location: 1 Sample St.<br>Perfs/Time: 2:00pm each day<br>
Event / Entry Fee / Added Money: <br><ul class="races"><li>Open 5D / $65.00 / $250.00</li>
<li>Youth / $20.00 / $0</li></ul>
<ul class="plain no-indent"><li><strong>EOO:</strong> Online </li><li><strong>Ground Rules:</strong> Office fee $15.
Note: no dogs. <a href="/file/9/Ground Rules.pdf">Rules</a></li></ul></div>"""
RODEO = """<div class="rodeo" id="rodeo902" data-search="y"><strong>Other Town, OK
<span class="status revised">REVISED</span>
(05/30/2027) 01/02/2027 - 01/02/2027</strong> <span class="status approved">Approved</span><br>
<span class="rodeo-name">Mock Pro Rodeo</span><br/>Arena: Big Barn<br>
Stock Contractor: Mock Stock Co <br/></div></body>"""


class ParseTest(unittest.TestCase):
    def setUp(self):
        self.jackpot, self.rodeo = parse.events(f"<body>{JACKPOT}{RODEO}", URL)

    def test_the_facts_of_an_event(self):
        got = {
            k: self.jackpot[k]
            for k in ("wpra_id", "name", "kind", "start_date", "end_date", "city", "state", "producer")
        }
        self.assertEqual(
            got,
            {
                "wpra_id": "901",
                "name": "Mock & Sample Fest",
                "kind": "Jackpot",
                "start_date": "2026-11-28",
                "end_date": "2026-11-29",
                "city": "Mock Town",
                "state": "TX",
                "producer": "Sample Producers",
            },
        )
        self.assertEqual((self.jackpot["venue"], self.jackpot["address"]), ("Sample Arena", "1 Sample St."))
        self.assertEqual(self.jackpot["source_url"], URL + "#rodeo901")

    def test_details_keep_their_words(self):
        details = dict(self.jackpot["details"])
        self.assertEqual(details["Class, entry fee, added money"], "Open 5D / $65.00 / $250.00\nYouth / $20.00 / $0")
        self.assertEqual(details["Entries open"], "Online")
        self.assertIn("Office fee $15. Note: no dogs.", details["Ground Rules"])
        self.assertEqual(
            self.jackpot["files"], [{"name": "Rules", "url": "https://example.test/file/9/Ground%20Rules.pdf"}]
        )

    def test_a_revised_mark_is_not_the_event_date(self):
        self.assertEqual(
            (self.rodeo["start_date"], self.rodeo["city"], self.rodeo["state"]), ("2027-01-02", "Other Town", "OK")
        )
        self.assertEqual(dict(self.rodeo["details"])["Last changed"], "May 30, 2027")
        self.assertEqual((self.rodeo["producer"], self.rodeo["stock_contractor"]), (None, "Mock Stock Co"))


if __name__ == "__main__":
    unittest.main()
