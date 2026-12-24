#!/usr/bin/env python3
"""The name cleanup on a scratch Postgres with made-up people (seed.sql): what joins, what must never join, undo,
placeholders and event links. The database is wiped first.
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 names_test.py"""

import json
import os
import unittest

from scratch import (
    KEEP,
    LIVE,
    UNDO,
    UNDO_APART,
    UNDO_ASK,
    UNDO_CLAIMS,
    UNDO_KEEP,
    UNDO_LEFT,
    UNDO_PAGES,
    UNDO_SHARED,
    UNDO_SHARED_READ,
    UNDO_TIMES,
    apply,
    build,
    call,
    functions,
    one,
    seed,
    sql,
)

RUN = "select horsegpt_read.names_run()"
JOINED = "select json_object_agg(slug, main_slug) from horsegpt_read.ent_join where status = 'joined'"
HELD = "select held_back from horsegpt_read.ent_pair_proof where slug_a = :'a' and slug_b = :'b'"
PEOPLE = "select md5(string_agg(p::text, '' order by slug)) from horsegpt_read.ent_person p"
ADDED = """select count(*) from pg_tables
where tablename in ('ent_join', 'ent_word', 'ent_event', 'ent_wpra_class', 'wpra_events')"""
WPRA_PAGE = """insert into raw.wpra_events (wpra_id, name, state, venue, producer, details, source_url)
values ('901', 'Mock Winter Series', 'TX', 'Mock Arena', 'Mock Barrels LLC', '[["Entry fee", "$40"]]', 'https://example.test/901')"""

HAND_PAIR = """insert into horsegpt_read.ent_maybe_same (kind, slug_a, slug_b, reason, score)
values ('person', 'd01', 'k01', 'test', 0.5) on conflict do nothing"""


def joined() -> dict[str, str]:
    return json.loads(sql(JOINED) or "{}")


@unittest.skipUnless(os.environ.get("NAMES_DB_URL"), "needs NAMES_DB_URL (a scratch database that may be wiped)")
class NamesTest(unittest.TestCase):
    def setUp(self):
        build()
        self.before = functions()
        seed()
        apply()
        self.first = json.loads(sql(RUN))

    def decide(self, says):
        return sql(
            "select public.horsegpt_entity_maybe_same_decide('admin', 'person', 'c01', 'c02', :'s', 'tester')", s=says
        )

    def test_starts_from_the_live_functions(self):
        self.assertEqual(self.before, {n: m for n, (_, m) in LIVE.items()})

    def test_only_proven_pairs_join(self):
        self.assertEqual(joined(), {"a02": "a01", "b02": "b01", "h01": "h02"})

    def test_why_the_others_wait(self):
        for a, b, why in (
            ("d01", "d02", "middle"),
            ("e01", "e02", "Jr/Sr"),
            ("g01", "g02", "both men and women"),
            ("j01", "j02", "too few"),
        ):
            self.assertIn(why, sql(HELD, a=a, b=b))
        # "Horse 1" is never a shared horse, and two people in one name are never a pair
        for a, b in (("k01", "k02"), ("i01", "i02"), ("l01", "l02")):
            self.assertEqual(sql(HELD, a=a, b=b), "", a)

    def test_money_is_never_added(self):
        p = one("horsegpt_entity_person", "k", "a02")
        self.assertEqual((p["slug"], p["name"], p["results"], p["money"]), ("a01", "Dana Testerly", 900, 5000))
        self.assertEqual(p["sources"], {"barrel": ["dana testerly"], "prca": ["777"]})
        other = [(o["name"], o["checks"]) for o in call("horsegpt_entity_names", "k", "a01") if o["what"] == "name"]
        self.assertEqual(other, [("Dana Testerly-Mock", 12)])

    def test_search_shows_one_row(self):
        for q in ("dana testerly", "testerly mock", "sampleton"):
            self.assertEqual(len(call("horsegpt_entity_search", "k", q)), 1, q)
        self.assertEqual(call("horsegpt_entity_search", "k", "mockford casey")[0]["name"], "Casey Mockford")

    def test_joint_names_link_to_each_person(self):
        got = {r["slug"] for r in call("horsegpt_entity_names", "k", "f01") if r["what"] == "person"}
        self.assertEqual(got, {"f02", "f03"})

    def test_undo_is_remembered(self):
        self.assertEqual(sql("select public.horsegpt_entity_join_undo('admin', 'a02', 'tester', 'not them')"), "t")
        sql(RUN)
        self.assertNotIn("a02", joined())
        self.assertEqual(one("horsegpt_entity_person", "k", "a02")["slug"], "a02")
        logged = "select count(*) from horsegpt_read.ent_join_log where slug = 'a02' and action = 'undone'"
        self.assertEqual(sql(logged), "1")

    def test_decisions_count(self):
        self.assertEqual(self.decide("same"), "t")
        self.assertEqual(joined()["c02"], "c01")
        sql(RUN)
        self.assertEqual(joined()["c02"], "c01")
        self.decide("different")
        sql(RUN)
        self.assertNotIn("c02", joined())

    def hand_join(self):
        """An admin joins two pages that share no horse and no checks, then the nightly run comes."""
        sql(HAND_PAIR)
        sql("delete from horsegpt_read.ent_pair_proof where slug_a = 'd01' and slug_b = 'k01'")
        # one join is a big share of this small set, and the run would stop
        sql("update pipeline.settings set value = 100 where key = 'names_drop_stop_pct'")
        sql("select public.horsegpt_entity_maybe_same_decide('admin', 'person', 'd01', 'k01', 'same', 'tester')")
        self.assertTrue({"d01", "k01"} & set(joined()))
        sql(RUN)
        return bool({"d01", "k01"} & set(joined()))

    def test_a_join_made_by_hand_lasts(self):
        self.assertTrue(self.hand_join())

    def test_a_page_added_to_a_group_waits_for_the_night(self):
        sql(HAND_PAIR.replace("'d01', 'k01'", "'a01', 'd01'"))
        sql("select public.horsegpt_entity_maybe_same_decide('admin', 'person', 'a01', 'd01', 'same', 'tester')")
        self.assertNotIn("d01", joined())
        sql(RUN)
        self.assertEqual((joined()["a02"], joined()["d01"]), ("a01", "a01"))

    def test_undo_of_keep_decisions(self):
        prove = """select md5(pg_get_functiondef('horsegpt_read.names_prove()'::regprocedure)
          || pg_get_functiondef('horsegpt_read.names_join(uuid)'::regprocedure))"""
        fixed = sql(prove)
        sql(UNDO_KEEP.read_text())
        build()
        seed()
        old = apply(before=KEEP) or sql(prove)
        sql((UNDO.parent / KEEP).read_text())
        self.assertEqual(sql(prove), fixed)
        sql(UNDO_KEEP.read_text())
        self.assertEqual(sql(prove), old)
        self.assertFalse(self.hand_join(), "without the change the nightly run takes it back")

    def test_second_run_changes_nothing(self):
        again = json.loads(sql(RUN))
        counts = (again["join"]["changed"], again["join"]["dropped"], again["found"], again["events"])
        self.assertEqual(counts, (0, 0, 0, 0))

    def test_a_bad_load_cannot_wipe_joins(self):
        sql("delete from horsegpt_read.ent_horse_person")
        self.assertTrue(json.loads(sql(RUN))["join"]["stopped"])
        self.assertEqual(len(joined()), 3)

    def test_horse_1_is_not_a_horse(self):
        self.assertEqual(call("horsegpt_entity_search", "k", "horse 1"), [])
        self.assertEqual(call("horsegpt_entity_horse", "k", "m03"), [])
        self.assertEqual(one("horsegpt_entity_horse", "k", "m07")["name"], "Colt 45")  # a real name stays
        self.assertEqual([h["name"] for h in call("horsegpt_entity_person_horses", "k", "a01")], ["Colt 45"])
        got = call("horsegpt_results_for", "k", "rider", "barrel", "dee fewchecks")
        self.assertEqual({(r["horse"], r["horse_ref"]) for r in got}, {(None, None)})
        kept = sql("select count(*) from barrel_db.results where horse_key = 'horse 1'")
        self.assertEqual(kept, "16")  # the source keeps what was typed

    def test_every_result_opens_its_event(self):
        got = call("horsegpt_results_for", "k", "rider", "barrel", "dana testerly", 500)
        got += call("horsegpt_results_for", "k", "rider", "barrel", "dana testerly", 500, 500)
        self.assertEqual((len(got), {bool(r["event_ref"]) for r in got}), (712, {True}))
        made = next(r for r in got if r["event_ref"].startswith("nd-"))
        ev = one("horsegpt_event_get", "k", "barrel", made["event_ref"])
        self.assertEqual((ev["name"], ev["city"]), (made["event_name"], "Sampletown"))
        self.assertEqual(len(call("horsegpt_event_results", "k", "barrel", made["event_ref"])), 1)
        named = one("horsegpt_event_get", "k", "barrel", "55")
        self.assertEqual((named["name"], named["venue"]), ("Winter Sample Race", "Sample Arena"))
        self.assertEqual(len(call("horsegpt_events_find", "k", "winter sample")), 1)

    def test_wpra_events_show_their_own_page(self):
        self.assertEqual(
            one("horsegpt_event_get", "k", "barrel", "wpra-901")["name"], "Mocktown, TX 03/03/2024 Jackpot"
        )  # before the page is read
        sql(WPRA_PAGE)
        sql(RUN)
        got = call("horsegpt_results_for", "k", "rider", "barrel", "dee fewchecks")[0]
        self.assertEqual((got["event_ref"], got["event_name"]), ("wpra-901", "Mock Winter Series"))
        for ref in ("wpra-901", "wpra-circuit-901"):
            ev, more = (one(fn, "k", "barrel", ref) for fn in ("horsegpt_event_get", "horsegpt_event_details"))
            self.assertEqual((ev["name"], ev["venue"]), ("Mock Winter Series", "Mock Arena"), ref)
            self.assertEqual((more["producer"], more["details"]), ("Mock Barrels LLC", [["Entry fee", "$40"]]), ref)
        riders = [r["rider"] for r in call("horsegpt_event_results", "k", "barrel", "wpra-901")]
        self.assertEqual(riders, ["Dee Fewchecks"])  # not the breakaway roper from the same town and day
        self.assertEqual(len(call("horsegpt_events_at", "k", "producer", "mock barrels llc")), 2)

    def test_events_by_producer_venue_and_town(self):
        for what, name, n in (
            ("producer", "mock producers", 1),
            ("venue", "Sample Arena", 1),
            ("town", "Sampletown, TX", 33),
        ):
            self.assertEqual(len(call("horsegpt_events_at", "k", what, name)), n, what)

    def test_keys_are_checked(self):
        for fn, *args in (
            ("horsegpt_entity_names", "no", "a01"),
            ("horsegpt_events_at", "no", "town", "x"),
            ("horsegpt_event_details", "no", "barrel", "x"),
            ("horsegpt_entity_joins", "k"),
            ("horsegpt_entity_pairs", "k", None, None),
            ("horsegpt_entity_join_undo", "k", "a02", "x"),
            ("horsegpt_entity_pair_ai", "k", "a", "b", "same", "x"),
        ):
            with self.assertRaisesRegex(RuntimeError, "not allowed", msg=fn):
                call(fn, *args)

    def test_ai_note_never_joins(self):
        sql("select public.horsegpt_entity_pair_ai('admin', 'c01', 'c02', 'same', 'looks swapped')")
        sql(RUN)
        self.assertNotIn("c02", joined())
        pair = next(p for p in call("horsegpt_entity_pairs", "admin", "person", "open") if p["slug_a"] == "c01")
        self.assertEqual((pair["ai_says"], pair["status"]), ("same", "open"))

    def test_undo_puts_everything_back(self):
        people = sql(PEOPLE)
        for undo in (
            UNDO_TIMES,
            UNDO_LEFT,
            UNDO_ASK,
            UNDO_SHARED_READ,
            UNDO_SHARED,
            UNDO_PAGES,
            UNDO_APART,
            UNDO_CLAIMS,
            UNDO_KEEP,
            UNDO,
        ):  # newest first
            sql(undo.read_text())
        self.assertEqual((functions(), sql(ADDED), sql(PEOPLE)), (self.before, "0", people))
        apply()
        sql(RUN)
        self.assertEqual(len(joined()), 3)

    def test_files_can_run_twice(self):
        apply()
        self.assertEqual(len(joined()), 3)


if __name__ == "__main__":
    unittest.main(verbosity=2)
