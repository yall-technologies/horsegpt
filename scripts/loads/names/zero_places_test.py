#!/usr/bin/env python3
"""A place of 0 is no place, and "JT Horse 1" is no horse.
Made-up rows on a scratch Postgres; the database is wiped first.
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 zero_places_test.py"""

import json
import os
import unittest

from no_times_test import ADD, BODIES, EDITS, text
from scratch import apply, build, call, seed, sql

FILE = "20261224_names_19_zero_places.sql"
LISTS = """select md5(concat((select string_agg(p.name_norm || p.is_on, '' order by p.name_norm)
  from horsegpt_read.ent_placeholder p), (select string_agg(list || word, '' order by list, word)
  from horsegpt_read.ent_word)))"""
# time, place typed at the show: time, place and order number the page should show
RUNS = [
    (17.512, "1", "17.512", "1", 1),
    (99.999, "0", None, "No time", None),
    (18.204, "0", "18.204", None, None),
    (None, "0", None, None, None),
    (99.999, "10", None, "10", 10),
    (19.1, "00", "19.1", None, None),
]
HORSES = """insert into barrel_db.horses (horse_key, horse_name, results, sire) values
  ('jt horse 1', 'JT Horse 1', 5, null), ('mockname horse 2', 'Mockname Horse 2', 3, null),
  ('mock horse 3', 'Mock Horse 3', 2, 'Mock Sire'), ('mock iron horse 2', 'Mock Iron Horse 2', 2, null),
  ('mock horse', 'Mock Horse', 2, null)"""


@unittest.skipUnless(os.environ.get("NAMES_DB_URL"), "needs NAMES_DB_URL (a scratch database that may be wiped)")
class ZeroPlacesTest(unittest.TestCase):
    def setUp(self):
        build()
        seed()
        apply(before=FILE)
        rows = [
            {"src": "MOCK", "who": f"Mock Timer{i}", "t": t, "place": p, "points": None}
            for i, (t, p, *_) in enumerate(RUNS)
        ]
        sql(ADD, rows=json.dumps(rows))
        sql(HORSES)
        sql("select horsegpt_read.names_placeholders()")
        self.state = [sql(q) for q in (BODIES, EDITS, LISTS)]
        for _ in range(2):  # a second run changes nothing
            sql(f"begin;\n{text(FILE)}\ncommit;")

    def shown(self, rows, *cols):
        return {r["rider"]: tuple(None if r[c] is None else str(r[c]) for c in cols) for r in rows}

    def test_a_zero_place_is_no_place(self):
        want = {f"Mock Timer{i}": (t, p) for i, (_, _, t, p, _) in enumerate(RUNS)}
        event = call("horsegpt_event_results", "k", "barrel", "nt1")
        self.assertEqual(self.shown(event, "time_sec", "place"), want)
        self.assertEqual(
            {r["rider"]: r["place_n"] for r in event}, {f"Mock Timer{i}": r[4] for i, r in enumerate(RUNS)}
        )
        history = call("horsegpt_results_for", "k", "horse", "barrel", "mock clockhorse")
        self.assertEqual(self.shown(history, "time_sec", "place"), want)

    def test_initials_and_a_number_are_no_horse(self):
        hidden = json.loads(
            sql("""select json_agg(h order by h) from unnest(array['jt horse 1', 'mockname horse 2', 'mock horse 3',
              'mock iron horse 2', 'mock horse']) h where horsegpt_read.names_no_horse(h)""")
        )
        self.assertEqual(hidden, ["jt horse 1", "mockname horse 2"])

    def test_undo_leaves_the_earlier_files_as_they_were(self):
        sql(text(f"UNDO_{FILE}"))
        self.assertEqual([sql(q) for q in (BODIES, EDITS, LISTS)], self.state)


if __name__ == "__main__":
    unittest.main(verbosity=2)
