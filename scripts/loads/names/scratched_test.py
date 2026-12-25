#!/usr/bin/env python3
"""A scratched horse is out on every page and is nobody's run.
Made-up rows on a scratch Postgres; the database is wiped first.
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 scratched_test.py"""

import json
import os
import unittest

import show_sport_test as sport
from no_times_test import BODIES, text
from scratch import call, sql

FILE = "20261225_records_29_scratched.sql"
ADD = """insert into barrel_db.results (row_uuid, source_platform, source_event_id, source_result_id, event_name,
  event_date, class_name, rider_name, rider_key, horse_name, horse_key, division, time_sec, time_raw, place)
select gen_random_uuid(), 'eBarrelRacing', 'out1', 'out' || o, 'Mock Outs', '2026-05-02', 'Open', x->>0, lower(x->>0),
  'Mock Outer', 'mock outer', x->>1, (x->>2)::numeric, x->>2, x->>3
from json_array_elements(:'rows'::json) with ordinality a(x, o)"""
ROWS = [
    ("Mock Out One", "SCR", None, None),
    ("Mock Out Two", " n/s", 999, "0"),
    ("Mock Out Three", "NS", 14.9, None),
    ("Mock Out Four", "NT", None, None),
    ("Mock Out Five", "SCR", 16.2, "3"),
    ("Mock Out Six", "1D", 15.5, "1"),
    ("Mock Out One", "1D", 15.9, "2"),
]


def runs(kind, key):
    return tuple(
        sql(
            "select concat_ws(' ', coalesce((select runs from records.name_runs where kind = :'t' and name_key = :'k'),"
            " 0),"
            " case :'t' when 'rider' then (select results from barrel_db.riders where rider_key = :'k')"
            " else (select results from barrel_db.horses where horse_key = :'k') end)",
            t=kind,
            k=key,
        ).split()
    )


@unittest.skipUnless(os.environ.get("NAMES_DB_URL"), "needs NAMES_DB_URL (a scratch database that may be wiped)")
class ScratchedTest(unittest.TestCase):
    def setUp(self):
        sport.ShowSportTest.setUp(self)
        sql(ADD, rows=json.dumps(ROWS))
        sql("""create temp table touched as select distinct k.kind, k.k from barrel_db.results r cross join lateral
          (values ('rider', r.rider_key), ('horse', r.horse_key)) k(kind, k) where r.source_event_id = 'out1';
          select records.recount_touched(); select horsegpt_read.count_events(array['out1'])""")
        sql(sport.NIGHT)
        self.state = [sql(BODIES), sql(sport.RECORDS), sport.said()]
        self.assertEqual(runs("horse", "mock outer"), ("7", "7"))
        sql(f"begin;\n{text(FILE)}\ncommit;")

    def test_it_is_out_on_the_show_page(self):
        got = {}
        for r in call("horsegpt_event_runs", "k", "barrel", "out1", 500, 0):
            got.setdefault(r["rider"][9:], []).append(r["place"])
        self.assertEqual(
            {k: sorted(map(str, v)) for k, v in got.items()},
            {
                "One": ["2", "Out"],
                "Two": ["Out"],
                "Three": ["Out"],
                "Four": ["None"],
                "Five": ["3"],
                "Six": ["1"],
            },
        )

    def test_and_on_the_pages_of_the_rider_and_the_horse(self):
        lines = call("horsegpt_results_for", "k", "rider", "barrel", "mock out one", 50, 0)
        self.assertEqual(sorted(r["place"] for r in lines), ["2", "Out"])

    def test_it_is_no_run(self):
        self.assertEqual((runs("rider", "mock out one"), runs("rider", "mock out two")), (("1", "1"), ("0", "0")))
        self.assertEqual(runs("horse", "mock outer"), ("4", "4"))
        counts = {r["counts_as"]: r["runs"] for r in call("horsegpt_event_counts", "k", "barrel", "out1")}
        self.assertEqual(counts, {None: 4, "Scratched": 3})

    def test_undo(self):
        sql(sport.NIGHT)
        sql(text(f"UNDO_{FILE}"))
        self.assertEqual([sql(BODIES), sql(sport.RECORDS), sport.said()], self.state)
        sql(text(f"UNDO_{sport.FILE}"))
        kept = "select count(*) from records.name_counts where name_key ~ '^mock k'"
        self.assertEqual(sql(kept), "0")


if __name__ == "__main__":
    unittest.main(verbosity=2)
