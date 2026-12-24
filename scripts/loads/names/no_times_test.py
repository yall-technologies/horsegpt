#!/usr/bin/env python3
"""A no-time (99.999, 777, 916.198) shows no seconds and is never a best time; a real run is untouched.
Made-up rows on a scratch Postgres; the database is wiped first.
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 no_times_test.py"""

import json
import os
import unittest

from scratch import ROOT, apply, build, call, seed, sql

FILE = "20261224_names_18_no_times.sql"
BODIES = """select md5(string_agg(pg_get_functiondef(p.oid), '' order by p.oid::regprocedure::text)) from pg_proc p
where p.prokind = 'f' and p.pronamespace in ('public'::regnamespace, 'horsegpt_read'::regnamespace)"""
EDITS = """select md5(concat((select string_agg(fn || after_md5, '' order by fn) from horsegpt_read.ent_fn_edit),
  (select string_agg(fn || new_text, '' order by n) from horsegpt_read.ent_fn_line)))"""
ADD = """insert into barrel_db.results (source_platform, source_event_id, event_date, rider_name, rider_key,
  horse_name, horse_key, time_sec, place, points)
select src, 'nt1', '2024-05-01', who, lower(who), 'Mock Clockhorse', 'mock clockhorse', t, place, points
from json_to_recordset(:'rows') x(src text, who text, t numeric, place text, points numeric)"""
# source, time, place, points: what the page should show
RUNS = [
    ("MOCK", 17.512, "3", 5, "17.512", "3"),
    ("MOCK", 61.594, None, None, "61.594", None),
    ("MOCK", 99.999, None, 0, None, "No time"),
    ("MOCK", 916.198, None, None, None, "No time"),
    ("MOCK", 102.986, None, None, "102.986", None),
    ("MOCK", 152.331, None, None, "152.331", None),
    ("MOCK", 777, None, None, None, "No time"),
    ("MOCK", 77.777, "54", None, None, "54"),
    ("BBR", 922, None, 15.327, None, None),
    ("BBR", 7, None, 16.501, None, None),
    ("BBR", 17, "2", 4, "17", "2"),
]


def text(file: str) -> str:
    return (ROOT / "yalls-backend" / file).read_text()


@unittest.skipUnless(os.environ.get("NAMES_DB_URL"), "needs NAMES_DB_URL (a scratch database that may be wiped)")
class NoTimesTest(unittest.TestCase):
    def setUp(self):
        build()
        seed()
        apply(before=FILE)
        rows = [
            {"src": src, "who": f"Mock Timer{i}", "t": time, "place": place, "points": points}
            for i, (src, time, place, points, _, _) in enumerate(RUNS)
        ]
        sql(ADD, rows=json.dumps(rows))
        self.state = [sql(BODIES), sql(EDITS)]
        for _ in range(2):  # a second run changes nothing
            sql(f"begin;\n{text(FILE)}\ncommit;")

    def shown(self, rows):
        return {r["rider"]: (None if r["time_sec"] is None else str(r["time_sec"]), r["place"]) for r in rows}

    def test_pages_show_seconds_only_for_real_times(self):
        want = {f"Mock Timer{i}": (time, place) for i, (*_, time, place) in enumerate(RUNS)}
        self.assertEqual(self.shown(call("horsegpt_results_for", "k", "horse", "barrel", "mock clockhorse")), want)
        self.assertEqual(self.shown(call("horsegpt_event_results", "k", "barrel", "nt1")), want)

    def test_points_still_meet_their_run(self):
        extra = sql("select public.horsegpt_event_extra('k', 'barrel', 'nt1')->'points'")
        self.assertIn('"points": 5', extra)
        self.assertNotIn("15.327", extra)
        self.assertNotIn("99.999", extra)

    def test_a_person_can_change_the_line(self):
        sql("update horsegpt_read.ent_time_rule set is_on = false where id = 'no_time'")
        rows = self.shown(call("horsegpt_event_results", "k", "barrel", "nt1"))
        self.assertEqual(rows["Mock Timer3"], ("916.198", None))

    def test_undo_leaves_the_earlier_files_as_they_were(self):
        sql(text(f"UNDO_{FILE}"))
        self.assertEqual([sql(BODIES), sql(EDITS)], self.state)


if __name__ == "__main__":
    unittest.main(verbosity=2)
