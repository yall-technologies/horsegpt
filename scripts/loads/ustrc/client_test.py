#!/usr/bin/env python3
"""Proves USTRC's event list is read right, on a made-up page.
Usage: python3 scripts/loads/ustrc/client_test.py (no database or network needed)"""

import datetime
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import client

ITEM = """<li data-event-id="{n}"><div class="author-title"> <h2>Rope &amp; Co</h2> <span>{days}</span></div>
<div class="schedule-info"> <h2>USTRC- A Classic</h2><ul><li><span>Location:</span> Town, NM</li>
<li><span>Payout:</span> $1</li></ul></div></li>"""


class EventsTest(unittest.TestCase):
    def test_events_with_their_days(self):
        got = client.read_events(ITEM.format(n=1, days="Nov 14-15, 2026") + ITEM.format(n=2, days="Sep 13, 2026"))
        self.assertEqual([(e["event_id"], e["start_date"], e["end_date"]) for e in got],
                         [(1, datetime.date(2026, 11, 14), datetime.date(2026, 11, 15)),
                          (2, datetime.date(2026, 9, 13), datetime.date(2026, 9, 13))])
        self.assertEqual((got[0]["event_name"], got[0]["producer"], got[0]["place"]),
                         ("USTRC- A Classic", "Rope & Co", "Town, NM"))


if __name__ == "__main__":
    unittest.main()
