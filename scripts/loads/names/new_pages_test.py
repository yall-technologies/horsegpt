#!/usr/bin/env python3
"""A rider or horse with a run gets a page, old pages get today's totals, stand-ins get none; the undo is exact.
Made-up rows on a scratch Postgres; the database is wiped first.
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 new_pages_test.py"""

import json
import os
import re
import unittest

import run_counts_test as runs
from no_times_test import text
from scratch import ENTITIES, ROOT, one, sql

FILE = "20261225_records_21_pages.sql"
PAGES = """select md5(concat((select string_agg(to_jsonb(e)::text, '' order by slug) from horsegpt_read.ent_person e),
  (select string_agg(to_jsonb(h)::text, '' order by slug) from horsegpt_read.ent_horse h),
  (select string_agg(to_jsonb(l)::text, '' order by to_jsonb(l)::text) from horsegpt_read.ent_horse_person l)))"""
ADD = """alter table barrel_db.riders add column if not exists horses bigint;
insert into barrel_db.riders (rider_key, rider_name, hometown, results, horses)
  values ('mock newby', 'MOCK NEWBY', 'Mocktown, TX', 2, 1), ('non member', '** Non Member **', null, 1, 1),
    ('mock idle', 'Mock Idle', null, 0, 0), ('mock line', 'Mock Line 1D - 4th', null, 1, 1);
insert into barrel_db.horses (horse_key, horse_name, dob, sire, results)
  values ('mock fresh', 'MOCK FRESH', '2015', 'Mock Sire', 2), ('horse 1', 'Horse 1', null, null, 1),
    ('mock line open 4d barrels', 'Mock Line Open 4D Barrels', null, null, 1);
insert into barrel_db.results (source_platform, source_event_id, event_date, class_name, rider_name, rider_key,
  horse_name, horse_key, time_sec, payout) values
  ('SGP', 's9', '2024-05-01', 'Open', 'MOCK NEWBY', 'mock newby', 'MOCK FRESH', 'mock fresh', 15.5, 20),
  ('SGP', 's9', '2025-05-01', 'Youth', 'MOCK NEWBY', 'mock newby', 'MOCK FRESH', 'mock fresh', 15.5, 10),
  ('SGP', 's9', '2024-05-01', 'Open', '** Non Member **', 'non member', 'Horse 1', 'horse 1', 15.9, 0),
  ('SGP', 's9', '2024-05-01', 'Open', 'Mock Line 1D - 4th', 'mock line', 'Mock Line Open 4D Barrels',
    'mock line open 4d barrels', 15.8, 0);
update horsegpt_read.ent_person set results = 20, money = 7, sources = sources || '{"prca": ["1"]}'
  where slug = 'aaaaaaaaaaaa'"""
LINK = "select n from horsegpt_read.ent_horse_person where person_slug = :'slug'"
FIND = "select slug from horsegpt_read.ent_{} where name_norm = '{}'"


def helpers():
    """The small name readers of the page list, from the file that made it."""
    found = re.findall(
        r"create or replace function horsegpt_read\.ent_(?:okname|pname|year|disp|state|city)\(.*?\$\$.*?\$\$;",
        (ROOT / "registry" / ENTITIES).read_text(),
        re.S,
    )
    return "\n".join(found)


@unittest.skipUnless(os.environ.get("NAMES_DB_URL"), "needs NAMES_DB_URL (a scratch database that may be wiped)")
class NewPagesTest(unittest.TestCase):
    def setUp(self):
        runs.RunCountsTest.setUp(self)
        sql(helpers())
        sql(ADD)
        sql("select records.read_name_runs()")
        self.pages = sql(PAGES)
        self.job = sql(runs.leftovers.CLASSES)
        sql(f"begin;\n{text(FILE)}\ncommit;")

    def page(self, table, name):
        return sql(FIND.format(table, name))

    def test_a_new_rider_and_horse_get_linked_pages(self):
        rider = one("horsegpt_entity_person", "k", self.page("person", "mock newby"))
        self.assertEqual((rider["name"], rider["state"], rider["results"], rider["money"]), ("Mock Newby", "TX", 2, 30))
        horse = one("horsegpt_entity_horse", "k", self.page("horse", "mock fresh"))
        self.assertEqual((horse["sire_name"], horse["foal_year"], horse["last_year"]), ("Mock Sire", 2015, 2025))
        self.assertEqual(sql(LINK, slug=rider["slug"]), "2")

    def test_stand_ins_and_names_without_runs_get_none(self):
        self.assertEqual([self.page("person", n) for n in ("non member", "mock idle", "mock line 1d 4th")], [""] * 3)
        self.assertEqual(self.page("horse", "mock line open 4d barrels"), "")
        self.assertEqual(sql("select count(*) from records.page_changes where made and kind = 'horse' "
                             "and slug = left(md5('barrel:horse 1'), 12)"), "0")  # fmt: skip

    def test_old_pages_say_todays_totals(self):
        horse = one("horsegpt_entity_horse", "k", "bbbbbbbbbbbb")
        self.assertEqual((horse["results"], horse["money"]), (8, 150))
        rider = one("horsegpt_entity_person", "k", "aaaaaaaaaaaa")  # its PRCA list is longer, so that one stands
        self.assertEqual((rider["results"], rider["money"]), (20, 150))

    def test_a_second_night_changes_nothing(self):
        before = sql(PAGES)
        again = json.loads(sql("select records.read_pages()"))
        self.assertEqual([again, sql(PAGES)], [{"people": 0, "horses": 0, "totals": 0, "links": 0}, before])

    def test_undo(self):
        sql(text(f"UNDO_{FILE}"))
        self.assertEqual([sql(PAGES), sql(runs.leftovers.CLASSES)], [self.pages, self.job])
        sql(text(f"UNDO_{runs.FILE}"))


if __name__ == "__main__":
    unittest.main(verbosity=2)
