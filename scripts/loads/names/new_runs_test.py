#!/usr/bin/env python3
"""Runs we never had go in once, doubtful ones wait, counts follow, and the undo takes back only ours.
Made-up pages and rows on a scratch Postgres; the database is wiped first.
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 new_runs_test.py"""

import json
import os
import unittest

import run_fixes_test as fixes
from scratch import sql

NEW = "20261224_records_10_new_runs.sql"
LISTS = """alter table barrel_db.riders add column if not exists horses bigint, add column if not exists sources bigint,
  add column if not exists row_uuid uuid;
alter table barrel_db.horses add column if not exists sources bigint, add column if not exists first_date text,
  add column if not exists last_date text, add column if not exists row_uuid uuid;
insert into barrel_db.riders (rider_key, rider_name, results)
  values ('mock ann', 'Mock Ann', 1), ('mock horse1', 'Mock Horse1', 1);"""
STATE = """select md5(string_agg(t, '' order by t)) from (select to_jsonb(r)::text t from barrel_db.results r
  union all select to_jsonb(p)::text from barrel_db.riders p
  union all select to_jsonb(h)::text from barrel_db.horses h) x"""
APPLY = "select records.apply_run_fixes('ebr'), records.plan_new_runs('ebr')"
ADDED = """select jsonb_agg(jsonb_build_array(rider_name, class_name, dup_reason) order by source_result_id)
from barrel_db.results where source_result_id like 'ebr-%-n%'"""
TWINS = """insert into raw.result_page_rows (source, page_id, seq, rider, horse, seconds)
select 'ebr', '2', 100 + n, 'Mock Twin' || n, 'Mock Twin Horse', 20 + n / 10.0 from generate_series(1, 9) n;
insert into barrel_db.results (source_platform, source_event_id, source_result_id, rider_key, horse_key, time_sec)
select 'OTHER', 'x', 'x' || n, 'mock twin' || n, 'mock twin horse', 20 + n / 10.0
from generate_series(1, :'count'::int) n"""
MOST = "update records.settings set value = :'most' where key = 'new_runs_unpaired_most'"
WAITS = """select jsonb_object_agg(w.rider || ' ' || a.seq, a.unsure) from records.run_adds a
join raw.result_page_rows w using (source, page_id, seq) where a.unsure is not null"""
HELD_AS = """update barrel_db.results set rider_key = :'rider', time_sec = :'time'
where source_result_id = 'ebr-1-r00009'"""
RIDER = "select to_jsonb(p) from barrel_db.riders p where rider_key = '{}'"


@unittest.skipUnless(os.environ.get("NAMES_DB_URL"), "needs NAMES_DB_URL (a scratch database that may be wiped)")
class NewRunsTest(unittest.TestCase):
    def setUp(self):
        fixes.start()
        sql(LISTS)
        sql(f"begin;\n{(fixes.FOLDER / NEW).read_text()}\ncommit;")
        sql(MOST, most=20)  # one of the six runs held at the made-up show has no line there
        self.start = sql(STATE)

    def go(self):
        sql(APPLY)
        return sql("select records.add_new_runs('ebr')"), sql("select records.recount_names()")

    def test_only_lines_without_a_run_are_new(self):
        self.go()
        names = [row[0] for row in json.loads(sql(ADDED))]
        self.assertEqual(sorted(names), ["Mock Added", "Mock Added", "Mock Dee2"])

    def test_adding_twice_adds_nothing(self):
        self.go()
        self.assertEqual(sql("select records.plan_new_runs('ebr') + records.add_new_runs('ebr')"), "0")

    def test_a_line_like_a_run_we_could_not_pair_waits(self):
        sql("""update barrel_db.results set rider_key = 'mock added' where source_result_id = 'ebr-1-r00009'""")
        self.go()
        self.assertEqual([row[0] for row in json.loads(sql(ADDED))], ["Mock Dee2"])
        self.assertEqual(sql("select count(*) from records.run_adds where unsure is not null"), "2")

    def test_a_show_that_pairs_badly_waits_whole(self):
        sql(MOST, most=10)
        self.go()
        self.assertEqual([row[0] for row in json.loads(sql(ADDED))], ["Mock Dee2"])
        self.assertEqual({why.split()[0] for why in json.loads(sql(WAITS)).values()}, {"too"})

    def test_part_of_the_name_or_the_same_time_waits(self):
        for rider, time, waiting in (("added", 19.9, 2), ("ghost", 19.9, 0), ("ghost", 16.0, 1)):
            sql(HELD_AS, rider=rider, time=time)
            sql(APPLY)
            self.assertEqual(len(json.loads(sql(WAITS) or "{}")), waiting, (rider, time))

    def copy_of(self, count):
        """Another site shows the first of these new runs too; which of ours are then marked as copies."""
        sql(TWINS, count=count)
        self.go()
        return sorted(row[0] for row in json.loads(sql(ADDED)) if row[2] == "xsite_rider_horse_time")

    def test_a_show_that_stands_on_two_sites_is_marked_as_copies(self):
        self.assertEqual(self.copy_of(6), [f"Mock Twin{n}" for n in range(1, 7)])

    def test_one_run_alike_is_no_copy(self):
        self.assertEqual(self.copy_of(1), [])

    def test_the_lists_are_counted_again_and_keep_every_name(self):
        self.go()
        added = json.loads(sql(RIDER.format("mock added")))
        self.assertEqual([added["results"], added["horses"], added["sources"]], [2, 2, 1])
        self.assertEqual(json.loads(sql(RIDER.format("mock horse1")))["results"], 0)

    def test_undo_takes_back_only_what_was_added(self):
        self.go()
        sql((fixes.FOLDER / f"UNDO_{NEW}").read_text())
        sql("select records.undo_run_fixes('ebr')")
        self.assertEqual(sql(STATE), self.start)


if __name__ == "__main__":
    unittest.main(verbosity=2)
