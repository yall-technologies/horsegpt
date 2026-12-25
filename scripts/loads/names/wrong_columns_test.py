#!/usr/bin/env python3
"""A horse printed as the rider, a name in the time column, a place before the name and a class under the division go
where they belong; pages of names nobody has go. Made-up rows on a scratch Postgres; the database is wiped first.
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 wrong_columns_test.py"""

import json
import os
import unittest

import show_sport_test as sport
import time_words_test as words
from no_times_test import BODIES, text
from pulled_results_test import STATE
from scratch import call, sql

FILE = "20261225_records_36_wrong_columns.sql"
EBR, PAYOUT = "eBarrelRacing", "Colorado Classic Stallion Owners Payout - Maturity Average"
# as printed: site, show, class, division, place, rider, horse, time, pay; then the same without site and show
ROWS = [
    (
        (EBR, "ebr-1498", None, None, "1", "MOCK FEATHERS", "MOCK KNOWN", "15.6", 90),
        ["MOCK KNOWN", "MOCK FEATHERS", "Youth Short Go", None, "1", 15.6, 90],
    ),
    (
        (EBR, "ebr-1498", "Sweep. 1st Go", "1D", "1", "MOCK KNOWN", "MOCK FEATHERS", "15.7", 80),
        ["MOCK KNOWN", "MOCK FEATHERS", "Sweep. 1st Go", "1D", "1", 15.7, 80],
    ),
    (
        (EBR, "ebr-13294", "Futurity", "2D", "4", "Mock Colt", "Mock Futured", "17.1", 70),
        ["Mock Futured", "Mock Colt", "Futurity", "2D", "4", 17.1, 70],
    ),
    (
        (EBR, "ebr-13294", "Futurity Average", "1D", "2", "Mock Averaged", "Mock Filly", "34.1", 60),
        ["Mock Averaged", "Mock Filly", "Futurity Average", "1D", "2", 34.1, 60],
    ),
    (
        ("SaddleBook", "2028", PAYOUT, None, "1", "Mock Stud", "Mock Owner", "31.2", 50),
        ["Mock Owner", "Mock Stud", PAYOUT, None, "1", 31.2, 50],
    ),
    (
        (EBR, "ebr-10669", "AVERAGE", "1D", "1", "Mocky Ann", "Shifted", "Mock Comet", 34.05),
        ["Mocky Ann Shifted", "Mock Comet", "AVERAGE", "1D", "1", 34.05, None],
    ),
    (
        (EBR, "ebr-10669", "AVERAGE", "-", None, "Mocky Ann", "Unplaced", None, 0),
        ["Mocky Ann Unplaced", None, "AVERAGE", "-", None, None, None],
    ),
    (
        (EBR, "ebr-10669", "AVERAGE", "1D", "2", "Mock Una", "Thompsen", "Mock Una Horse", 37.6),
        ["Mock Una Thompsen", "Mock Una Horse", "AVERAGE", "1D", "2", 37.6, None],
    ),
    (
        (EBR, "ebr-10669", "AVERAGE", "1D", "3", "Mock Duo", "Thompsen", "Mock Duo Horse", 37.7),
        ["Mock Duo Thompsen", "Mock Duo Horse", "AVERAGE", "1D", "3", 37.7, None],
    ),
    (
        (EBR, "ebr-669", None, "Fut. Trials 1D", None, "1. Mock Numbered", "Mock Seven", "16.4", 40),
        ["Mock Numbered", "Mock Seven", "Fut. Trials", "1D", "1", 16.4, 40],
    ),
    (
        (EBR, "ebr-669", None, "Derby Finals", None, "12. Mock Finalist", "Mock Eight", "16.5", 30),
        ["Mock Finalist", "Mock Eight", "Derby Finals", None, "12", 16.5, 30],
    ),
    (
        (EBR, "ebr-483", "Senior", "1D", "3", "3. Mock Senior", "Mock Nine", "16.6", 20),
        ["Mock Senior", "Mock Nine", "Senior", "1D", "3", 16.6, 20],
    ),
    (
        (EBR, "ebr-484", None, "NT", None, "Mock Plain", "Mock Ten", None, None),
        ["Mock Plain", "Mock Ten", None, "NT", None, None, None],
    ),
    (
        (EBR, "ebr-484", None, "2D", "1", "Mock Plain", "Mock Ten", "16.7", 10),
        ["Mock Plain", "Mock Ten", None, "2D", "1", 16.7, 10],
    ),
]
ADD = """insert into barrel_db.results (row_uuid, source_platform, source_event_id, source_result_id, event_name,
  event_date, class_name, division, place, rider_name, rider_key, horse_name, horse_key, time_raw, time_sec, payout,
  run_type)
select gen_random_uuid(), x->>0, x->>1, 'col' || o, 'Mock Columns ' || (x->>1), '2026-05-02', x->>2, x->>3, x->>4,
  x->>5, records.barrel_key(x->>5), x->>6, records.barrel_key(x->>6), x->>7, records.seconds_of(x->>7),
  (x->>8)::numeric, 'run' from json_array_elements(:'rows'::json) with ordinality a(x, o);
create temp table touched as select distinct k.kind, k.k from barrel_db.results r cross join lateral
  (values ('rider', r.rider_key), ('horse', r.horse_key)) k(kind, k)
  where r.event_name like 'Mock Columns %' and k.k <> '';
select records.recount_touched(); select records.read_class_names();
select horsegpt_read.count_events(array(select distinct source_event_id from barrel_db.results
  where event_name like 'Mock Columns %'))"""
LINES = """select json_agg(json_build_array(rider_name, horse_name, class_name, division, place, time_sec, payout)
  order by substring(source_result_id from 4)::int) from barrel_db.results where source_result_id like 'col%'"""
# "Mocky Ann" is also in the older list, with one result and no money. "Mock Numbered" was joined to "1. Mock Numbered",
# and a question asks whether "12. Mock Finalist" is somebody else. The horse "Mock Stud" has the rider's address.
AROUND = """update horsegpt_read.ent_person set sources = sources || '{"equine": ["900001"]}' where name = 'Mocky Ann';
insert into equine_db.results (id, rider_id, status) values (900001, 900001, 'ok');
insert into horsegpt_read.ent_person (slug, name, name_norm, results, money, sources)
  values ('mocknumbered', 'Mock Numbered', 'mock numbered', 0, 0, '{"prca": ["900002"]}');
insert into horsegpt_read.ent_join (id, slug, name, main_slug, hub_slug, reason, horses, checks,
    status, changed_by, changed_at)
  select gen_random_uuid(), 'mocknumbered', 'Mock Numbered', slug, slug, 'made up', 0, 0, 'joined', 'test', now()
  from horsegpt_read.ent_person where name = '1. Mock Numbered';
insert into horsegpt_read.ent_maybe_same (kind, slug_a, slug_b, reason, score, status, created_at)
  select 'person', least(a.slug, 'mocknumbered'), greatest(a.slug, 'mocknumbered'), 'made up', 0.5, 'open', now()
  from horsegpt_read.ent_person a where a.name = '12. Mock Finalist';
insert into horsegpt_read.ent_horse (slug, name, name_norm, results, money, sources)
  select slug, 'Mock Stud', 'mock stud', 0, 0, '{"barrel": ["mock stud"]}'
  from horsegpt_read.ent_person where name = 'Mock Stud';
insert into horsegpt_read.ent_maybe_same (kind, slug_a, slug_b, reason, score, status, created_at)
  select 'horse', least(slug, 'mockhorse'), greatest(slug, 'mockhorse'), 'made up', 0.5, 'open', now()
  from horsegpt_read.ent_person where name = 'Mock Stud'"""
# "Thompsen" is a horse in the older list, and two riders' last name in the horse column: a shared name to the names run
SHARED = """update horsegpt_read.ent_horse set sources = sources || '{"equine": ["900003"]}' where name = 'Thompsen';
insert into equine_db.results (id, horse_id, status) values (900003, 900003, 'ok');
select horsegpt_read.names_run()"""
LINKS = """select md5(string_agg(t, '' order by t)) from (select to_jsonb(j)::text t from horsegpt_read.ent_join j
  union all select to_jsonb(m)::text from horsegpt_read.ent_maybe_same m) x"""
PEOPLE = "select string_agg(name, ', ' order by name) from horsegpt_read.ent_person where name_norm ~ :'like'"


@unittest.skipUnless(os.environ.get("NAMES_DB_URL"), "needs NAMES_DB_URL (a scratch database that may be wiped)")
class WrongColumnsTest(unittest.TestCase):
    def setUp(self):
        words.TimeWordsTest.setUp(self)
        sql(ADD, rows=json.dumps([row for row, _ in ROWS]))
        sql(sport.NIGHT)
        sql(SHARED)
        sql(sport.NIGHT)
        sql(AROUND)
        self.state = [sql(q) for q in (BODIES, sport.RECORDS, STATE, LINES, LINKS)]
        self.assertIn("Mock Colt", sql(PEOPLE, like="mock colt"))
        sql(f"begin;\n{text(FILE)}\ncommit;")

    def test_every_word_stands_where_it_belongs(self):
        self.assertEqual(json.loads(sql(LINES)), [after for _, after in ROWS])

    def test_the_pages_follow(self):
        self.assertEqual(
            sql(PEOPLE, like="mock (colt|feathers|stud|numbered|futured|owner)$"),
            "Mock Futured, Mock Numbered, Mock Owner",
        )
        (run,) = call("horsegpt_results_for", "k", "rider", "barrel", "mock futured", 50, 0)
        self.assertEqual((run["horse"], run["time_sec"]), ("Mock Colt", 17.1))
        self.assertEqual(call("horsegpt_results_for", "k", "rider", "barrel", "mock colt", 50, 0), [])

    def test_a_clock_is_nobodys_money(self):
        won = "select usd_won from barrel_db.riders where rider_key = 'mocky ann shifted'"
        self.assertEqual(sql(won), "")

    def test_a_second_night_changes_nothing(self):
        state = sql(STATE)
        sql(sport.NIGHT)
        self.assertEqual(sql(STATE), state)

    def test_nobody_outside_reads_the_lists(self):
        for role in ("anon", "authenticated"):
            self.assertEqual(sql(f"select has_table_privilege('{role}', 'records.columns_kept', 'select')"), "f")

    def test_a_page_in_another_list_stays_without_the_clock_money(self):
        page = "select concat_ws('|', results, money, sources) from horsegpt_read.ent_person where name = 'Mocky Ann'"
        self.assertEqual(sql(page), '1|0|{"equine": ["900001"]}')
        sql(sport.NIGHT)
        self.assertEqual(sql(page), '1|0|{"equine": ["900001"]}')

    def test_a_name_no_longer_shared_comes_back_without_the_clock_money(self):
        kept = """select concat_ws('|', before ->> 'results', trim_scale((before ->> 'money')::numeric))
          from horsegpt_read.ent_horse_shared"""
        self.assertEqual(sql(f"{kept} where horse_key = 'thompsen'"), "1|0")
        for job in ("select horsegpt_read.names_run()", sport.NIGHT, "select horsegpt_read.names_run()"):
            sql(job)
            page = """select concat_ws('|', results, trim_scale(money), sources)
              from horsegpt_read.ent_horse where name = 'Thompsen'"""
            self.assertEqual(sql(page), '1|0|{"equine": ["900003"]}')

    def test_no_wrong_page_stays_for_a_question_or_a_join(self):
        self.assertEqual(sql(PEOPLE, like="^[0-9]+ mock"), "")
        self.assertEqual(sql("select count(*) from horsegpt_read.ent_join where slug = 'mocknumbered'"), "0")
        self.assertEqual(
            sql("select string_agg(kind, ',') from horsegpt_read.ent_maybe_same where reason = 'made up'"), "horse"
        )
        self.assertEqual(sql("select count(*) from horsegpt_read.ent_horse where name = 'Mock Stud'"), "1")

    def test_undo(self):
        sql(text(f"UNDO_{FILE}"))
        self.assertEqual([sql(q) for q in (BODIES, sport.RECORDS, STATE, LINES, LINKS)], self.state)


if __name__ == "__main__":
    unittest.main(verbosity=2)
