#!/usr/bin/env python3
"""Office notes typed where a horse or a rider belongs ("Horse Not Licensed 1",
"Rider Designated"): no page, no search line, no link. Made-up rows on a scratch Postgres; the database is wiped first.
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 leftovers_test.py"""

import os
import unittest

from scratch import ROOT, apply, build, call, one, seed, sql

LEFT = "20261224_names_17_leftovers.sql"
BODIES = """select md5(string_agg(pg_get_functiondef(p.oid), '' order by p.oid::regprocedure::text)) from pg_proc p
where p.prokind = 'f' and p.pronamespace in ('public'::regnamespace, 'horsegpt_read'::regnamespace)"""
LISTS = """select md5(concat((select string_agg(to_jsonb(p)::text, '' order by name_norm)
  from horsegpt_read.ent_placeholder p),
  (select string_agg(fn || after_md5, '' order by fn) from horsegpt_read.ent_fn_edit),
  (select string_agg(list || word, '' order by list, word) from horsegpt_read.ent_word)))"""
ROWS = "select md5(concat((select string_agg(h::text, '' order by slug) from horsegpt_read.ent_{} h)))"
SHAPES = """
insert into horsegpt_read.ent_horse (slug, name, name_norm, sire_name, sire_slug, offspring, results, is_sire, sources)
  values
  ('n1', 'Horse Not Licensed 1', 'horse not licensed 1', null, null, 0, 32, false, '{"equine": ["701"]}'),
  ('n2', 'Horse 1 Mls', 'horse 1 mls', null, 'n6', 0, 88, false, '{"barrel": ["horse 1 mls"]}'),
  ('n3', 'Horse 1 Mocksurname', 'horse 1 mocksurname', null, null, 0, 3, false, '{"barrel": ["horse 1 mocksurname"]}'),
  ('n4', 'Unknown Horse', 'unknown horse', 'MOCK SIRE', null, 0, 3, false, '{"equine": ["702"]}'),
  ('n5', 'Mock Showhorse', 'mock showhorse', null, 'n6', 0, 4, false, '{"equine": ["703"]}'),
  ('n6', 'Mock Leftsire', 'mock leftsire', null, null, 2, 0, true, '{}');
insert into horsegpt_read.ent_person (slug, name, name_norm, roles, results, money, sources) values
  ('q1', 'Horse 1', 'horse 1', '{rider}', 4, 0, '{"barrel": ["horse 1"]}'),
  ('q2', 'Rider Designated', 'rider designated', '{rider}', 76, 0, '{"equine": ["801"]}'),
  ('q3', 'Rider Testington', 'rider testington', '{rider}', 2, 0, '{"equine": ["802"]}');
insert into horsegpt_read.ent_horse_person values ('n5', 'q2', 'rider', 1, null, null),
  ('n5', 'q3', 'rider', 1, null, null);
insert into equine_db.horses (id, name, name_norm) values
  (701, 'Horse Not Licensed 1', 'horse not licensed 1'), (703, 'Mock Showhorse', 'mock showhorse');
insert into equine_db.people (id, display_name, name_norm) values
  (801, 'Rider Designated', 'rider designated'), (802, 'Rider Testington', 'rider testington');
insert into equine_db.events (id, name, year) values (901, 'Mock Reining', 2020);
insert into equine_db.results (horse_id, rider_id, event_id, place) values (701, 802, 901, 1), (703, 801, 901, 2);
insert into barrel_db.results (source_platform, source_event_id, event_date, rider_name, rider_key,
  horse_name, horse_key) values ('MOCK', '88', '2024-01-01', 'Horse 1', 'horse 1', 'Horse 1 Mls', 'horse 1 mls');
insert into barrel_db.riders (rider_key, rider_name, results) values ('horse 1', 'Horse 1', 4);
insert into horsegpt_read.barrel_events values ('88', 'Mock Left', '2024-01-01', null, null, 'MOCK', 1, 0, null);
"""


def file(name: str) -> str:
    return (ROOT / "yalls-backend" / name).read_text()


@unittest.skipUnless(os.environ.get("NAMES_DB_URL"), "needs NAMES_DB_URL (a scratch database that may be wiped)")
class LeftoversTest(unittest.TestCase):
    def setUp(self):
        build()
        seed()
        apply(before=LEFT)
        sql(SHAPES)
        sql("select horsegpt_read.names_placeholders()")
        self.state = [sql(q) for q in (BODIES, LISTS, ROWS.format("horse"), ROWS.format("person"))]
        for _ in range(2):  # a second run changes nothing
            sql(f"begin;\n{file(LEFT)}\ncommit;")

    def found(self, words):
        return {r["slug"] for r in call("horsegpt_entity_search", "k", words)}

    def test_notes_have_no_page_and_no_search_line(self):
        for slug in ("n1", "n2"):
            self.assertEqual(call("horsegpt_entity_horse", "k", slug), [], slug)
        for slug in ("n3", "n4", "n5"):  # a surname after it, a sire that proves a horse, a real name
            self.assertEqual(one("horsegpt_entity_horse", "k", slug)["slug"], slug)
        for slug in ("q1", "q2"):
            self.assertEqual(call("horsegpt_entity_person", "k", slug), [], slug)
        self.assertEqual(one("horsegpt_entity_person", "k", "q3")["slug"], "q3")
        self.assertEqual(self.found("horse 1"), {"n3"})
        self.assertEqual(self.found("rider"), {"q3"})

    def test_the_finder_leaves_notes_out(self):
        for words in ("horse not licensed", "rider designated", "horse 1"):
            names = {r["name"] for r in call("horsegpt_results_find", "k", words)}
            self.assertFalse(names & {"Horse Not Licensed 1", "Rider Designated", "Horse 1", "Horse 1 Mls"}, names)
        self.assertIn("Rider Testington", {r["name"] for r in call("horsegpt_results_find", "k", "rider")})

    def test_an_early_undo_of_file_15_is_refused(self):
        with self.assertRaisesRegex(RuntimeError, "run their undos first"):
            sql(file("UNDO_20261224_names_15_shared_horses_read.sql"))

    def test_no_link_leads_to_a_note(self):
        show = {r["place_n"]: r for r in call("horsegpt_event_results", "k", "equine", "901")}
        self.assertEqual([show[1][c] for c in ("horse", "horse_ref", "rider_ref")], [None, None, "802"])
        self.assertEqual([show[2][c] for c in ("horse_ref", "rider", "rider_ref")], ["703", "Rider Designated", None])
        (run,) = call("horsegpt_event_results", "k", "barrel", "88")
        self.assertEqual([run[c] for c in ("horse", "horse_ref", "rider", "rider_ref")], [None, None, "Horse 1", None])
        (mine,) = call("horsegpt_results_for", "k", "horse", "equine", "703")
        self.assertEqual((mine["rider"], mine["rider_ref"]), ("Rider Designated", None))
        self.assertEqual([p["slug"] for p in call("horsegpt_entity_horse_people", "k", "n5")], ["q3"])

    def test_search_and_page_count_the_same_offspring(self):
        (hit,) = call("horsegpt_entity_search", "k", "mock leftsire")
        self.assertIn("1 offspring", hit["detail"])
        self.assertEqual(one("horsegpt_entity_horse", "k", "n6")["offspring"], 1)

    def test_a_person_can_bring_a_name_back(self):
        sql("update horsegpt_read.ent_no_person set is_on = false where name_norm = 'rider designated'")
        sql("select horsegpt_read.names_run()")
        self.assertEqual(one("horsegpt_entity_person", "k", "q2")["slug"], "q2")

    def test_undo_leaves_the_earlier_files_as_they_were(self):
        sql(file(f"UNDO_{LEFT}"))
        after = [sql(q) for q in (BODIES, LISTS, ROWS.format("horse"), ROWS.format("person"))]
        self.assertEqual(after, self.state)


if __name__ == "__main__":
    unittest.main(verbosity=2)
