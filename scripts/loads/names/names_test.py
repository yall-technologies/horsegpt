#!/usr/bin/env python3
"""The name cleanup on a scratch Postgres with made-up people: what joins, what must never join, undo, placeholders, event links.
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 names_test.py   (the database is wiped first)"""

import json
import os
import unittest

from scratch import LIVE, UNDO, apply, build, functions, sql

# slug, shown name, state, results, money, barrel key or prca id
PEOPLE = [
    ("a01", "Dana Testerly", "TX", 900, 5000, "barrel:dana testerly"),  # maiden + married name, 12 of the same checks
    ("a02", "Dana Testerly-Mock", "TX", 40, 4000, "prca:777"),
    ("b01", "Robin Sampleton", None, 50, 100, "barrel:robin sampleton"),  # "Last, First" and same horse
    ("b02", "Sampleton, Robin", None, 60, 200, "barrel:sampleton robin"),
    ("c01", "Casey Mockford", None, 5, 1, "barrel:casey mockford"),  # swapped, but no shared horse
    ("c02", "Mockford, Casey", None, 5, 1, "barrel:mockford casey"),
    ("d01", "Lee A Fixture", None, 5, 1, "barrel:lee a fixture"),  # different middle initials, same horse
    ("d02", "Lee B Fixture", None, 5, 1, "barrel:lee b fixture"),
    ("e01", "Jo Placard", None, 5, 1, "barrel:jo placard"),  # parent and child on one horse
    ("e02", "Jo Placard Jr", None, 5, 1, "barrel:jo placard jr"),
    ("f01", "Ann & Bo Joiner", None, 0, 0, "barrel:ann bo joiner"),  # two people in one name
    ("f02", "Ann Joiner", None, 9, 1, "barrel:ann joiner"),
    ("f03", "Bo Joiner", None, 8, 1, "barrel:bo joiner"),
    ("g01", "Sam Shortname", None, 5, 1, "barrel:sam shortname"),  # Samantha or Samuel? same horse, held for a person
    ("g02", "Samuel Shortname", None, 5, 1, "barrel:samuel shortname"),
    ("h01", "Kit Marker (Q)", None, 5, 1, "barrel:kit marker q"),
    ("h02", "Kit Marker", None, 7, 1, "barrel:kit marker"),
    ("i01", "Pat Example, Lou Example", None, 2, 1, "barrel:pat example lou example"),  # comma joins two whole names
    ("i02", "Pat Example", None, 9, 1, "barrel:pat example"),
    ("l01", "Ora Twofold Hal Twofold", None, 2, 1, "barrel:ora twofold hal twofold"),  # two people run together, same horse
    ("l02", "Ora Twofold", None, 9, 1, "barrel:ora twofold"),
    ("j01", "Dee Fewchecks", "TX", 9, 1, "barrel:dee fewchecks"),  # only 4 of the same checks
    ("j02", "Dee Other", "TX", 9, 1, "prca:888"),
    ("k01", "Uma Onlyplace", None, 9, 1, "barrel:uma onlyplace"),  # share nothing but "Horse 1"
    ("k02", "Onlyplace, Uma", None, 9, 1, "barrel:onlyplace uma"),
]
HORSES = [("m01", "Made Up Dasher"), ("m02", "Second Sample Horse"), ("m03", "Horse 1"), ("m04", "Third Sample Horse"),
          ("m05", "Fourth Sample Horse"), ("m06", "Fifth Sample Horse"), ("m07", "Colt 45")]
RIDES = [("m01", "b01"), ("m01", "b02"), ("m02", "d01"), ("m02", "d02"), ("m04", "e01"), ("m04", "e02"), ("m05", "g01"), ("m05", "g02"),
         ("m06", "h01"), ("m06", "h02"), ("m06", "i01"), ("m06", "i02"), ("m06", "l01"), ("m06", "l02"), ("m06", "f01"), ("m06", "f02"), ("m03", "k01"), ("m03", "k02"),
         ("m03", "a01"), ("m07", "a01")]


def lit(v: object) -> str:
    return "null" if v is None else "'" + str(v).replace("'", "''") + "'"


def seed() -> None:
    out = []
    for slug, name, state, results, money, src in PEOPLE:
        kind, ref = src.split(":")
        out.append(f"insert into horsegpt_read.ent_person values ({lit(slug)}, {lit(name)}, horsegpt_read.ent_norm({lit(name)}), '{{rider}}',"
                   f" null, {lit(state)}, {results}, {money}, 1, {lit(json.dumps({kind: [ref]}))});")
    for slug, name in HORSES:
        out.append(f"insert into horsegpt_read.ent_horse (slug, name, name_norm, results, sources) values ({lit(slug)}, {lit(name)},"
                   f" lower({lit(name)}), 5, jsonb_build_object('barrel', jsonb_build_array(lower({lit(name)}))));"
                   f"insert into barrel_db.horses (horse_key, horse_name, results) values (lower({lit(name)}), {lit(name)}, 5);")
    for horse, person in RIDES:
        out.append(f"insert into horsegpt_read.ent_horse_person values ({lit(horse)}, {lit(person)}, 'rider', 3, '2020-05-01', '2024-05-01');")
    out.append("insert into prca_db.event_codes values ('GB', 'Barrel racing', true);")
    for who, ref, key, n in (("Dana Testerly", "777", "dana testerly", 12), ("Dee Fewchecks", "888", "dee fewchecks", 4)):
        for i in range(n):
            day, rid = f"2023-{i + 1:02d}-10", f"{ref}{i}"
            out.append(f"insert into prca_db.rodeos values ('{rid}', 2023, 'Rodeo {rid}', 'Sampletown', 'TX', '{day}', '{day}');"
                       f"insert into prca_db.history_results values (2023, '{rid}', 'GB', '1', '1', '{ref}.0', 'x', 17.1, {500 + i}.25);"
                       "insert into barrel_db.results (source_platform, event_name, event_date, city, state, rider_name, rider_key, horse_name,"
                       f" horse_key, payout, place) values ('wpra.com', 'Rodeo {rid}', '{day}', 'Sampletown', 'TX', '{who}', '{key}',"
                       f" 'Horse 1', 'horse 1', {500 + i}.25, '1');")
    out.append("insert into barrel_db.results (source_platform, source_event_id, event_date, class_name, rider_name, rider_key, horse_name, horse_key, place)"
               " select 'NextGen', '55', '2024-02-02', 'Open 4D', 'Dana Testerly', 'dana testerly', 'Colt 45', 'colt 45', i::text from generate_series(1, 700) i;"
               "insert into horsegpt_read.barrel_events values ('55', null, '2024-02-02', null, null, 'NextGen', 700, 0, null);"
               "insert into raw.events values ('55', 'NextGen', 'Winter Sample Race', 'Sample Arena', 'Sampletown', 'TX', '2024-02-02', 'Mock Producers', '1');")
    # one WPRA town and date with two events: only the class tells them apart
    for ref, cls, who in (("901", "Open 4D (Barrels)", "Dee Fewchecks"), ("902", "Breakaway", "Uma Onlyplace")):
        out.append(f"insert into raw.wpra_results values ('{ref}', 'Mocktown, TX 03/03/2024 Jackpot', '2024-03-03', '{cls}');"
                   "insert into barrel_db.results (source_platform, event_name, event_date, city, state, class_name, rider_name, rider_key, place)"
                   f" values ('wpra.com', 'Mocktown, TX 03/03/2024 Jackpot', '2024-03-03', 'Mocktown', 'TX', '{cls}', '{who}', lower('{who}'), '1');")
    out.append("insert into horsegpt_read.barrel_events values ('wpra-circuit-901', 'Mocktown, TX Jackpot', '2024-03-03', 'Mocktown', 'TX', 'WPRA', 1, 0, null);")
    sql("\n".join(out))


def rows(query: str) -> list[dict]:
    return json.loads(sql(f"select coalesce(json_agg(t), '[]') from ({query}) t"))


def joined() -> dict[str, str]:
    return {r["slug"]: r["main_slug"] for r in rows("select slug, main_slug from horsegpt_read.ent_join where status = 'joined'")}


def held(a: str, b: str) -> str | None:
    got = rows(f"select held_back from horsegpt_read.ent_pair_proof where slug_a = '{a}' and slug_b = '{b}'")
    return got[0]["held_back"] if got else None


@unittest.skipUnless(os.environ.get("NAMES_DB_URL"), "needs NAMES_DB_URL (a scratch database that may be wiped)")
class NamesTest(unittest.TestCase):
    def setUp(self):
        build()
        self.before = functions()
        seed()
        apply()
        self.first = json.loads(sql("select horsegpt_read.names_run()"))

    def test_starts_from_the_live_functions(self):
        self.assertEqual(self.before, {n: m for n, (_, m) in LIVE.items()})

    def test_only_proven_pairs_join(self):
        self.assertEqual(joined(), {"a02": "a01", "b02": "b01", "h01": "h02"})

    def test_why_the_others_wait(self):
        self.assertIn("middle", held("d01", "d02"))
        self.assertIn("Jr/Sr", held("e01", "e02"))
        self.assertIn("both men and women", held("g01", "g02"))
        self.assertIn("too few", held("j01", "j02"))
        self.assertIsNone(held("k01", "k02"))  # "Horse 1" never counts as a shared horse
        self.assertIsNone(held("i01", "i02"))  # two people in one name are never a pair

    def test_money_is_never_added(self):
        p = rows("select * from public.horsegpt_entity_person('k', 'a02')")[0]
        self.assertEqual((p["slug"], p["name"], p["results"], p["money"]), ("a01", "Dana Testerly", 900, 5000))
        self.assertEqual(p["sources"], {"barrel": ["dana testerly"], "prca": ["777"]})
        other = rows("select * from public.horsegpt_entity_names('k', 'a01') where what = 'name'")
        self.assertEqual([(o["name"], o["checks"]) for o in other], [("Dana Testerly-Mock", 12)])

    def test_search_shows_one_row(self):
        for q in ("dana testerly", "testerly mock", "sampleton"):
            self.assertEqual(len(rows(f"select * from public.horsegpt_entity_search('k', '{q}')")), 1, q)
        self.assertEqual(rows("select name from public.horsegpt_entity_search('k', 'mockford casey')")[0]["name"], "Casey Mockford")

    def test_joint_names_link_to_each_person(self):
        got = {r["slug"] for r in rows("select slug from public.horsegpt_entity_names('k', 'f01') where what = 'person'")}
        self.assertEqual(got, {"f02", "f03"})

    def test_undo_is_remembered(self):
        self.assertEqual(sql("select public.horsegpt_entity_join_undo('admin', 'a02', 'tester', 'not them')"), "t")
        sql("select horsegpt_read.names_run()")
        self.assertNotIn("a02", joined())
        self.assertEqual(rows("select slug from public.horsegpt_entity_person('k', 'a02')")[0]["slug"], "a02")
        self.assertEqual(sql("select count(*) from horsegpt_read.ent_join_log where slug = 'a02' and action = 'undone'"), "1")

    def test_decisions_count(self):
        sql("select horsegpt_read.names_undo('b02', 'x', null)")
        self.assertEqual(sql("select public.horsegpt_entity_maybe_same_decide('admin', 'person', 'c01', 'c02', 'same', 'tester')"), "t")
        self.assertEqual(joined()["c02"], "c01")
        sql("select horsegpt_read.names_run()")
        self.assertEqual(joined()["c02"], "c01")
        sql("select public.horsegpt_entity_maybe_same_decide('admin', 'person', 'c01', 'c02', 'different', 'tester'); select horsegpt_read.names_run()")
        self.assertNotIn("c02", joined())

    def test_second_run_changes_nothing(self):
        again = json.loads(sql("select horsegpt_read.names_run()"))
        self.assertEqual((again["join"]["changed"], again["join"]["dropped"], again["found"], again["events"]), (0, 0, 0, 0))

    def test_a_bad_load_cannot_wipe_joins(self):
        sql("delete from horsegpt_read.ent_horse_person")
        self.assertTrue(json.loads(sql("select horsegpt_read.names_run()"))["join"]["stopped"])
        self.assertEqual(len(joined()), 3)

    def test_horse_1_is_not_a_horse(self):
        self.assertEqual(rows("select * from public.horsegpt_entity_search('k', 'horse 1')"), [])
        self.assertEqual(rows("select * from public.horsegpt_entity_horse('k', 'm03')"), [])
        self.assertEqual(len(rows("select * from public.horsegpt_entity_horse('k', 'm07')")), 1)  # Colt 45 stays
        self.assertEqual([h["name"] for h in rows("select * from public.horsegpt_entity_person_horses('k', 'a01')")], ["Colt 45"])
        wpra = rows("select * from public.horsegpt_results_for('k', 'rider', 'barrel', 'dee fewchecks')")
        self.assertEqual({(r["horse"], r["horse_ref"]) for r in wpra}, {(None, None)})
        self.assertEqual(sql("select count(*) from barrel_db.results where horse_key = 'horse 1'"), "16")  # the source keeps what was typed

    def test_every_result_opens_its_event(self):
        got = rows("select * from public.horsegpt_results_for('k', 'rider', 'barrel', 'dana testerly', 500)")
        got += rows("select * from public.horsegpt_results_for('k', 'rider', 'barrel', 'dana testerly', 500, 500)")
        self.assertEqual((len(got), {bool(r["event_ref"]) for r in got}), (712, {True}))
        made = next(r for r in got if r["event_ref"].startswith("nd-"))
        ev = rows(f"select * from public.horsegpt_event_get('k', 'barrel', '{made['event_ref']}')")
        self.assertEqual((ev[0]["name"], ev[0]["city"]), (made["event_name"], "Sampletown"))
        self.assertEqual(len(rows(f"select * from public.horsegpt_event_results('k', 'barrel', '{made['event_ref']}')")), 1)
        named = rows("select * from public.horsegpt_event_get('k', 'barrel', '55')")[0]
        self.assertEqual((named["name"], named["venue"]), ("Winter Sample Race", "Sample Arena"))
        self.assertEqual(len(rows("select * from public.horsegpt_events_find('k', 'winter sample')")), 1)

    def test_wpra_events_show_their_own_page(self):
        sql("insert into raw.wpra_events (wpra_id, name, state, venue, producer, details, source_url) values ('901', 'Mock Winter Series', 'TX',"
            " 'Mock Arena', 'Mock Barrels LLC', '[[\"Entry fee\", \"$40\"]]', 'https://example.test/901'); select horsegpt_read.names_run()")
        got = rows("select * from public.horsegpt_results_for('k', 'rider', 'barrel', 'dee fewchecks')")[0]
        self.assertEqual((got["event_ref"], got["event_name"]), ("wpra-901", "Mock Winter Series"))
        for ref in ("wpra-901", "wpra-circuit-901"):
            ev = rows(f"select * from public.horsegpt_event_get('k', 'barrel', '{ref}')")[0]
            more = rows(f"select * from public.horsegpt_event_details('k', 'barrel', '{ref}')")[0]
            self.assertEqual((ev["name"], ev["venue"], more["producer"], more["details"]),
                             ("Mock Winter Series", "Mock Arena", "Mock Barrels LLC", [["Entry fee", "$40"]]), ref)
        riders = [r["rider"] for r in rows("select * from public.horsegpt_event_results('k', 'barrel', 'wpra-901')")]
        self.assertEqual(riders, ["Dee Fewchecks"])  # not the breakaway roper from the same town and day
        self.assertEqual(rows("select name from public.horsegpt_event_get('k', 'barrel', 'wpra-902')")[0]["name"], "Mocktown, TX 03/03/2024 Jackpot")
        self.assertEqual(len(rows("select * from public.horsegpt_events_at('k', 'producer', 'mock barrels llc')")), 2)

    def test_events_by_producer_venue_and_town(self):
        for what, name, n in (("producer", "mock producers", 1), ("venue", "Sample Arena", 1), ("town", "Sampletown, TX", 33)):
            self.assertEqual(len(rows(f"select * from public.horsegpt_events_at('k', '{what}', '{name}')")), n, what)

    def test_keys_are_checked(self):
        for call in ("horsegpt_entity_names('no', 'a01')", "horsegpt_events_at('no', 'town', 'x')", "horsegpt_event_details('no', 'barrel', 'x')", "horsegpt_entity_joins('k')",
                     "horsegpt_entity_pairs('k', null, null)", "horsegpt_entity_join_undo('k', 'a02', 'x')", "horsegpt_entity_pair_ai('k', 'a', 'b', 'same', 'x')"):
            with self.assertRaisesRegex(RuntimeError, "not allowed", msg=call):
                sql(f"select * from public.{call}")

    def test_ai_note_never_joins(self):
        sql("select public.horsegpt_entity_pair_ai('admin', 'c01', 'c02', 'same', 'looks swapped'); select horsegpt_read.names_run()")
        self.assertNotIn("c02", joined())
        pair = rows("select * from public.horsegpt_entity_pairs('admin', 'person', 'open') where slug_a = 'c01'")[0]
        self.assertEqual((pair["ai_says"], pair["status"]), ("same", "open"))

    def test_undo_puts_everything_back(self):
        people = sql("select md5(string_agg(p::text, '' order by slug)) from horsegpt_read.ent_person p")
        sql(UNDO.read_text())
        self.assertEqual(functions(), self.before)
        self.assertEqual(sql("select count(*) from pg_tables where schemaname = 'horsegpt_read' and tablename in ('ent_join', 'ent_word', 'ent_event')"), "0")
        self.assertEqual(sql("select md5(string_agg(p::text, '' order by slug)) from horsegpt_read.ent_person p"), people)
        apply()
        sql("select horsegpt_read.names_run()")
        self.assertEqual(len(joined()), 3)

    def test_files_can_run_twice(self):
        apply()
        self.assertEqual(len(joined()), 3)


if __name__ == "__main__":
    unittest.main(verbosity=2)
