#!/usr/bin/env python3
"""Every name with a run finds its page: the one that proves itself, the only one of that name, or a new one.
Second entries and printed lines never start a page of their own; the undo is exact, also after a later join.
Made-up rows on a scratch Postgres; the database is wiped first.
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 new_pages_test.py"""

import json
import os
import re
import unittest

import run_counts_test as runs
from new_runs_test import LISTS as COLUMNS
from no_times_test import text
from scratch import ENTITIES, ROOT, call, one, sql

FILE = "20261225_records_21_pages.sql"
PAGES = """select md5(concat((select string_agg(to_jsonb(e)::text, '' order by slug) from horsegpt_read.ent_person e),
  (select string_agg(to_jsonb(h)::text, '' order by slug) from horsegpt_read.ent_horse h),
  (select string_agg(to_jsonb(l)::text, '' order by to_jsonb(l)::text) from horsegpt_read.ent_horse_person l)))"""
LISTS = """select md5(concat((select string_agg(r::text, '' order by rider_key) from barrel_db.riders r),
  (select string_agg(h::text, '' order by horse_key) from barrel_db.horses h)))"""
ADD = """insert into barrel_db.riders (rider_key, rider_name, hometown, results, horses)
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
# show, rider, horse, time
MORE = [
    ("p1", "Mock Newby", "Mock Leo", 15.1),
    ("p1", "Mock Newby", "Mock Leo-2", 15.2),  # his second entry on Mock Leo
    ("p1", "Mock Newby", "Mock Halo", 15.3),
    ("p1", "Mock Newby", "Mock Halo2", 15.4),
    ("p1", "Mock Other", "Mock Leo:3", 15.5),  # nobody knows whose Leo this is
    ("p1", "Mock Newby", "Mock Moon-1", 15.6),  # no page is called Mock Moon
    ("p1", "Mock Newby", "Mock Moon-2", 15.7),
    ("p1", "Mock Other", "Mock Colt 45", 15.8),
    ("p1", "Mock Other", "Mock Newton2", 15.85),  # there is a Mock Newton, ridden by somebody else
    ("p1", "Mock Newby", "Mock Newton", 15.86),
    ("p1", "Mock Other", "Mock Jet2", 15.87),  # there is no Mock Jet: his name as typed
    ("p1", "Mock Empty", "Vet Out #1", 15.9),  # her page has no results list yet
    ("p1", "Mock Twice", "Mock Ann", 16.1),  # two pages have her name, one shares a horse
    ("p1", "Mock Twins", "Mock Bob", 16.2),  # two pages have this name and nothing tells which
    ("p1", "TBD", "Mock Old Star", 16.3),  # the only page of that name is a horse foaled in 1950
    ("p1", "Mock Other-Sr", "Mock Colt 45", 16.4),
    ("p1", "Mock Cowboy", "Mock Colt 45", 16.5),  # his only page is a PRCA one
    ("p1", "Mock Lister", "Mock Colt 45", 16.6),  # her only page is a member list's
    ("p1", "Mock Other", "Presto", 16.7),  # a registered horse has this barn name
    ("p1", "Mock Other", "Mockstardancer", 16.8),  # one word, but too long to be shared
    ("p1", "Mock Other", "Mock Filly", 16.9),  # the only page of that name was one year old
]
RUN = """insert into barrel_db.results (source_platform, source_event_id, event_date, class_name, rider_name, rider_key,
  horse_name, horse_key, time_sec)
select 'NBHA', x->>0, '2024-06-01', 'Open', x->>1, lower(x->>1), x->>2, lower(x->>2), (x->>3)::numeric
from json_array_elements(:'rows'::json) x;
insert into horsegpt_read.ent_person (slug, name, name_norm, results, sources) values
  ('cccccccccc01', 'Mock Empty', 'mock empty', 0, '{}'), ('cccccccccc02', 'Mock Twice', 'mock twice', 4,
  '{"barrel": ["mock  twice"]}'),
  ('cccccccccc03', 'Mock Twice', 'mock twice', 9, '{"prca": ["7"]}'), ('cccccccccc04', 'Mock Twins', 'mock twins', 3,
  '{"prca": ["8"]}'),
  ('cccccccccc05', 'Mock Twins', 'mock twins', 2, '{"prca": ["9"]}');
insert into horsegpt_read.ent_horse (slug, name, name_norm, results, foal_year, sources)
  values ('dddddddddd01', 'Mock Old Star', 'mock old star', 0, 1950, '{"allbreed": ["5"]}'),
  ('dddddddddd02', 'Presto', 'presto', 0, 2015, '{"equine": ["6"]}'),
  ('dddddddddd03', 'Mockstardancer', 'mockstardancer', 0, 2015, '{"equine": ["7"]}'),
  ('dddddddddd04', 'Mock Filly', 'mock filly', 0, 2023, '{"equine": ["8"]}'),
  ('dddddddddd05', 'Mock Relic', 'mock relic', 0, 1940, '{"equine": ["9"]}');
insert into horsegpt_read.ent_person (slug, name, name_norm, results, sources) values
  ('cccccccccc06', 'Mock Cowboy', 'mock cowboy', 0, '{"prca": ["10"]}'),
  ('cccccccccc07', 'Mock Lister', 'mock lister', 0, '{"listed_in": ["nbha"]}');
insert into barrel_db.results (source_platform, source_event_id, event_date, rider_name, rider_key,
  horse_name, horse_key, time_sec)
  values ('NBHA', 'p2', null, 'Mock Other', 'mock other', 'Mock Relic', 'mock relic', 15.3);
insert into barrel_db.results (source_platform, source_event_id, event_date, rider_name, rider_key,
  horse_name, horse_key, time_sec)
  values ('SGP', 'p0', '2023-06-01', 'Mock  Twice', 'mock  twice', 'Mock Ann', 'mock ann', 15.2)"""
PAGE_OF = """select json_object_agg(slug, json_build_array(name, k)) from (select e.slug, min(e.name) name,
  string_agg(k, ',' order by k) k
  from horsegpt_read.ent_{} e, jsonb_array_elements_text(e.sources -> 'barrel') k group by 1) x"""
SHARED = """insert into horsegpt_read.ent_horse_shared (horse_key, hub_slug, riders, before)
  values ('mock leo', :'s', 2, '{}')"""
JOIN = """insert into horsegpt_read.ent_join (slug, name, main_slug, hub_slug, reason)
  values ('aaaaaaaaaaaa', 'Mock Carrier', :'s', :'s', 'test')"""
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
        sql(COLUMNS)
        sql(ADD)
        sql(RUN, rows=json.dumps(MORE))
        sql("select records.read_name_runs()")
        self.pages = [sql(q) for q in (PAGES, LISTS)]
        self.job = sql(runs.leftovers.CLASSES)
        sql(f"begin;\n{text(FILE)}\ncommit;")

    def page(self, table, name):
        return sql(FIND.format(table, name))

    def test_a_new_rider_and_horse_get_linked_pages(self):
        rider = one("horsegpt_entity_person", "k", self.page("person", "mock newby"))
        self.assertEqual((rider["name"], rider["state"], rider["results"], rider["money"]), ("Mock Newby", "TX", 9, 30))
        horse = one("horsegpt_entity_horse", "k", self.page("horse", "mock fresh"))
        self.assertEqual((horse["sire_name"], horse["foal_year"], horse["last_year"]), ("Mock Sire", 2015, 2025))
        # the horse of the first test, then Leo, Newton, Halo and Moon: both entries of a horse count as one
        self.assertEqual(sorted(sql(LINK, slug=rider["slug"]).split()), ["1", "2", "2", "2", "2"])

    def lists(self, table):
        """Every page's own barrel names, by the page's name and by its address."""
        rows = json.loads(sql(PAGE_OF.format(table)))
        return dict(rows.values()), {slug: keys for slug, (_, keys) in rows.items()}

    def test_a_second_entry_is_the_same_horse(self):
        names, _ = self.lists("horse")
        self.assertEqual(names["Mock Leo"], "mock leo,mock leo-2")
        self.assertEqual(names["Mock Halo"], "mock halo,mock halo2")
        self.assertEqual(names["Mock Moon"], "mock moon-1,mock moon-2")
        self.assertEqual(names["Mock Colt 45"], "mock colt 45")
        self.assertEqual(names["Mock Jet2"], "mock jet2")
        self.assertFalse(
            {"Mock Leo-2", "Mock Leo:3", "Mock Halo2", "Mock Newton2", "Mock Moon-1", "Vet Out #1"} & set(names)
        )

    def test_a_page_of_the_same_name_is_used_when_it_is_the_one(self):
        _, pages = self.lists("person")
        self.assertEqual(pages["cccccccccc01"], "mock empty")
        self.assertEqual(pages["cccccccccc02"], "mock  twice,mock twice")
        self.assertFalse({"cccccccccc03", "cccccccccc04", "cccccccccc05"} & set(pages))
        horses, by_slug = self.lists("horse")
        self.assertEqual(horses["Mock Old Star"], "mock old star")
        self.assertNotIn("dddddddddd01", by_slug)

    def test_what_gets_no_page_says_why(self):
        rows = json.loads(sql("select json_object_agg(name_key, why) from records.page_waiting"))
        self.assertEqual(rows["mock leo:3"], "a second entry, and nothing shows whose")
        self.assertEqual(rows["mock twins"], "several pages have this name")
        self.assertEqual({rows[k] for k in ("tbd", "vet out #1")}, {"a printed line, a note or half a name"})

    def test_a_name_alone_proves_nothing_on_a_page_from_other_records(self):
        rows = json.loads(sql("select json_object_agg(name_key, why) from records.page_waiting"))
        unproven = "one page has this name, and nothing shows it is the same one"
        self.assertEqual([rows.get(k) for k in ("mock cowboy", "presto", "mock relic")], [unproven] * 3)
        riders, by_slug = self.lists("person")
        self.assertEqual(by_slug["cccccccccc07"], "mock lister")
        horses, by_horse = self.lists("horse")
        self.assertEqual(by_horse["dddddddddd03"], "mockstardancer")
        self.assertEqual(horses["Mock Filly"], "mock filly")  # a page of its own, not the yearling's
        self.assertFalse({"cccccccccc06", "dddddddddd02", "dddddddddd04", "dddddddddd05"} & {*by_slug, *by_horse})

    def test_names_the_lists_never_got_can_be_searched(self):
        found = {r["name"]: r["results"] for r in call("horsegpt_results_find", "k", "mock other")}
        self.assertEqual(found["Mock Other"], 8)

    def test_undo_after_a_later_join(self):
        new = self.page("person", "mock newby")
        sql(JOIN, s=new)
        sql(SHARED, s=self.page("horse", "mock leo"))
        sql(text(f"UNDO_{FILE}"))
        self.assertEqual(sql("select count(*) from horsegpt_read.ent_join where main_slug = :'s'", s=new), "0")
        self.assertEqual(sql("select count(*) from horsegpt_read.ent_horse_shared where hub_slug is not null"), "0")
        self.assertEqual(one("horsegpt_entity_person", "k", "aaaaaaaaaaaa")["name"], "Mock Carrier")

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
        self.assertEqual([again.pop("waiting") > 0, sql(PAGES), any(again.values())], [True, before, False])

    def test_undo(self):
        sql(text(f"UNDO_{FILE}"))
        self.assertEqual([sql(PAGES), sql(LISTS), sql(runs.leftovers.CLASSES)], [*self.pages, self.job])
        sql(text(f"UNDO_{runs.FILE}"))


if __name__ == "__main__":
    unittest.main(verbosity=2)
