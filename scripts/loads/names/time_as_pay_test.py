#!/usr/bin/env python3
"""A clock reading that an office typed under Pay is a time, and nobody's money.
Made-up rows on a scratch Postgres; the database is wiped first.
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 time_as_pay_test.py"""

import json
import os
import unittest

import no_time_word_test as word
import scratched_test as out
import show_sport_test as sport
from no_times_test import BODIES, text
from scratch import sql

FILE = "20261225_records_31_time_as_pay.sql"
ADD = """insert into barrel_db.results (row_uuid, source_platform, source_event_id, source_result_id, event_name,
  event_date, class_name, rider_name, rider_key, horse_name, horse_key, division, time_sec, time_raw, place, payout)
select gen_random_uuid(), 'eBarrelRacing', x->>0, 'pay' || o, 'Mock Pays', '2026-05-02', x->>1, x->>2, lower(x->>2),
  'Mock Payer', 'mock payer', x->>3, (x->>4)::numeric, x->>4, x->>5, (x->>6)::numeric
from json_array_elements(:'rows'::json) with ordinality a(x, o)"""
# show, class, rider, division, time, place, pay
ROWS = [
    ("ebr-18959", "Poles", "Mock Pay One", "1D", 0, "1", 20.75),
    ("ebr-18959", "Poles", "Mock Pay Two", "NT", 0, None, 926.12),
    ("ebr-18959", "Open", "Mock Pay Three", "1D", 15.1, "1", 200),
    ("ebr-3767", "Y.C.", "Mock Pay Four", None, None, "1", 15.865),
    ("ebr-3767", "Y.C.", "Mock Pay Five", None, None, None, None),
]
LINES = """select json_object_agg(rider_name, json_build_array(time_sec, payout) order by rider_name)
from barrel_db.results where rider_name like 'Mock Pay %'"""
WON = "select coalesce(usd_won, 0)::float from barrel_db.horses where horse_key = 'mock payer'"

# the Y.C. lines were mended once before, from their own page
MENDED = """insert into records.run_fixes (run_uuid, source, page_id, seq, how, old, new, applied_at)
select row_uuid, 'ebr', '3767', 9000 + row_number() over (order by source_result_id), 'same row',
  jsonb_build_object('payout', null, 'class_name', null),
  jsonb_build_object('payout', payout, 'class_name', 'Y.C.'), now()
from barrel_db.results where source_event_id = 'ebr-3767' and class_name = 'Y.C.'"""
FIRST = """select json_object_agg(rider_name, json_build_array(class_name, time_sec, time_raw, payout)
  order by rider_name) from barrel_db.results where source_event_id = 'ebr-3767'"""


@unittest.skipUnless(os.environ.get("NAMES_DB_URL"), "needs NAMES_DB_URL (a scratch database that may be wiped)")
class TimeAsPayTest(unittest.TestCase):
    def setUp(self):
        sport.ShowSportTest.setUp(self)
        sql(ADD, rows=json.dumps(ROWS))
        sql("select records.read_classes()")  # Poles are no barrel money
        sql("""create temp table touched as select 'horse' kind, 'mock payer' k; select records.recount_touched();
          select horsegpt_read.count_events(array['ebr-18959', 'ebr-3767'])""")
        sql(sport.NIGHT)
        for file in (out.FILE, word.FILE):
            sql(f"begin;\n{text(file)}\ncommit;")
        sql(MENDED)
        self.state = [sql(q) for q in (BODIES, sport.RECORDS, LINES, WON)]
        sql(f"begin;\n{text(FILE)}\ncommit;")

    def test_the_clock_is_a_time_again(self):
        self.assertEqual(
            json.loads(sql(LINES)),
            {
                "Mock Pay One": [20.75, None],
                "Mock Pay Two": [926.12, None],
                "Mock Pay Three": [15.1, 200],
                "Mock Pay Four": [15.865, None],
                "Mock Pay Five": [None, None],
            },
        )

    def test_and_nobodys_money(self):
        self.assertEqual((float(self.state[3]), float(sql(WON))), (215.865, 200))

    def test_undo(self):
        sql(text(f"UNDO_{FILE}"))
        self.assertEqual([sql(q) for q in (BODIES, sport.RECORDS, LINES, WON)], self.state)
        sql("select records.undo_run_fixes('ebr')")  # and the first mend still gives back the oldest values
        self.assertEqual(
            json.loads(sql(FIRST)),
            {"Mock Pay Four": [None, None, None, None], "Mock Pay Five": [None, None, None, None]},
        )


if __name__ == "__main__":
    unittest.main(verbosity=2)
