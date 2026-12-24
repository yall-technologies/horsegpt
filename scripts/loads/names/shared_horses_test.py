#!/usr/bin/env python3
"""Barn names many horses share: one page per horse, on made-up riders and horses in a scratch Postgres (wiped first).
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 shared_horses_test.py"""

import hashlib
import os
import unittest

from scratch import HERE, ROOT, apply, build, call, one, seed, sql

SPLIT = "20261224_names_14_shared_horses.sql"
READ = "20261224_names_15_shared_horses_read.sql"
FUNCTIONS = """select md5(string_agg(pg_get_functiondef(p.oid), '' order by p.oid::regprocedure::text)) from pg_proc p
where p.prokind = 'f' and p.pronamespace in ('public'::regnamespace, 'horsegpt_read'::regnamespace)"""
HORSES = "select md5(string_agg(h::text, '' order by slug)) from horsegpt_read.ent_horse h"
RUN = "select horsegpt_read.names_run()"
EDITED = "select string_agg(fn, ' ') from horsegpt_read.ent_fn_edit"


def slug(key: str) -> str:
    """The address the site works out for a barrel results key (lib/data/entities.ts, horseNameBySource)."""
    return hashlib.md5(f"barrel:{key}".encode(), usedforsecurity=False).hexdigest()[:12]


def rider(i: int) -> str:
    return f"rider{i} barnsample"


def file(name: str) -> str:
    return (ROOT / "yalls-backend" / name).read_text()


def runs(ref: str) -> list[dict]:
    return call("horsegpt_results_for", "k", "horse", "barrel", ref)


@unittest.skipUnless(os.environ.get("NAMES_DB_URL"), "needs NAMES_DB_URL (a scratch database that may be wiped)")
class SharedHorsesTest(unittest.TestCase):
    def setUp(self):
        build()
        seed()
        apply(before=SPLIT)
        sql((HERE / "shared_shapes.sql").read_text())
        self.before = (sql(FUNCTIONS), sql(HORSES))
        for name in (SPLIT, READ):
            sql(f"begin;\n{file(name)}\ncommit;")

    def test_each_horse_has_its_own_page_and_runs(self):
        for i in (1, 2, 3, 4, 9):
            page = one("horsegpt_entity_horse", "k", slug(f"mockcash~{rider(i)}"))
            self.assertEqual((page["name"], page["results"], page["sire_name"]), ("Mockcash", 2, None))
            (ref,) = page["sources"]["barrel"]
            self.assertEqual({r["rider_ref"] for r in runs(ref)}, {rider(i)})
        # one registration number, and one person under two spellings: one horse, and both addresses open it
        for a, b in ((7, 8), (5, 6)):
            pages = [one("horsegpt_entity_horse", "k", slug(f"mockcash~{rider(i)}")) for i in (a, b)]
            self.assertEqual(pages[0], pages[1])
            self.assertEqual(pages[0]["results"], 4)
            self.assertEqual(len(runs(pages[0]["sources"]["barrel"][0])), 4)

    def test_names_that_are_one_horse_stay_whole(self):
        for key, n in (
            ("mocknumbered", 8),
            ("mockregisteredrunon", 6),
            ("mock busy champion", 108),
            ("mock two riders", 4),
        ):
            page = one("horsegpt_entity_horse", "k", slug(key))
            self.assertEqual((page["results"], page["sources"]), (n, {"barrel": [key]}))
            self.assertEqual(len(runs(key)), n)

    def test_the_old_page_keeps_only_what_it_proves(self):
        old = one("horsegpt_entity_horse", "k", slug("mockcash"))
        self.assertEqual(
            (old["results"], old["money"], old["sire_name"], old["sources"]), (2, 100, "MOCK SIRE", {"equine": ["501"]})
        )
        self.assertEqual([p["role"] for p in call("horsegpt_entity_horse_people", "k", slug("mockcash"))], ["owner"])
        self.assertEqual(runs("mockcash"), [])
        # a page that was only a name lists its riders, and can't be claimed or searched
        self.assertEqual(len(call("horsegpt_entity_horse_people", "k", slug("mock little fella"))), 11)
        claim = ("horsegpt_entity_claim_check", "k", "horse")
        self.assertEqual(call(*claim, slug("mock little fella"), None, None, "{}"), [])
        mine = one(*claim, slug(f"mock little fella~{rider(1)}"), None, None, "{r01}")
        self.assertEqual(mine["record_role"], "rider")
        self.assertIsNone(one(*claim, slug(f"mock little fella~{rider(1)}"), None, None, "{r02}")["record_role"])

    def test_a_page_spelled_another_way_is_still_found(self):
        self.assertEqual(one("horsegpt_entity_horse", "k", slug("8mockball"))["sources"], {})
        self.assertEqual(one("horsegpt_entity_horse", "k", slug(f"8mockball~{rider(1)}"))["name"], "8 Mock Ball")

    def test_every_link_leads_to_the_right_horse(self):
        mine = [h for h in call("horsegpt_entity_person_horses", "k", "r01") if h["name"] == "Mockcash"]
        self.assertEqual([h["slug"] for h in mine], [slug(f"mockcash~{rider(1)}")])
        self.assertEqual([p["slug"] for p in call("horsegpt_entity_horse_people", "k", mine[0]["slug"])], ["r01"])
        rode = {r["horse_ref"] for r in call("horsegpt_results_for", "k", "rider", "barrel", rider(8))}
        self.assertIn(f"mockcash~{rider(7)}", rode)
        self.assertIn("mock busy champion", rode)
        event = {r["horse_ref"] for r in call("horsegpt_event_results", "k", "barrel", "77")}
        self.assertNotIn("mockcash", event)
        self.assertIn(f"mockcash~{rider(1)}", event)
        found = {h["slug"]: h["detail"] for h in call("horsegpt_entity_search", "k", "mock little fella")}
        self.assertEqual(len(found), 11)
        self.assertEqual(found[slug(f"mock little fella~{rider(1)}")], "ridden by Rider1 Barnsample")
        refs = {h["ref"] for h in call("horsegpt_results_find", "k", "mockcash") if h["src"] == "barrel"}
        self.assertEqual(len(refs), 7)
        self.assertNotIn("mockcash", refs)

    def test_nightly_run_is_steady_and_a_person_can_turn_a_name_off(self):
        same = sql(HORSES)
        sql(RUN)
        self.assertEqual(sql(HORSES), same)
        sql("update horsegpt_read.ent_horse_shared set is_on = false where horse_key = 'mockcash'")
        sql(RUN)
        page = one("horsegpt_entity_horse", "k", slug("mockcash"))
        self.assertEqual(page["sources"], {"barrel": ["mockcash"], "equine": ["501"]})
        self.assertEqual(len(runs("mockcash")), 18)
        self.assertEqual(call("horsegpt_entity_horse", "k", slug(f"mockcash~{rider(1)}")), [])
        sql("update horsegpt_read.ent_horse_shared set is_on = true where horse_key = 'mockcash'")
        sql(RUN)
        self.assertEqual(
            sql(HORSES.replace("h::text", "to_jsonb(h)::text")), sql(HORSES.replace("h::text", "to_jsonb(h)::text"))
        )

    def test_a_bad_load_cannot_undo_the_split(self):
        sql("""insert into barrel_db.results (source_platform, event_date, rider_name, rider_key, horse_name, horse_key)
          select 'MOCK', '2024-01-01', 'Many' || i, 'many' || i, 'Mockmany', 'mockmany'
          from generate_series(1, 200) i""")
        sql(RUN)
        have = sql("select count(*) from horsegpt_read.ent_horse_part")
        sql("delete from barrel_db.results where horse_key = 'mockmany'")
        self.assertIn("stopped", sql("select horsegpt_read.names_horses()"))
        self.assertEqual(sql("select count(*) from horsegpt_read.ent_horse_part"), have)

    def test_undo_restores_every_function_and_page(self):
        self.assertGreaterEqual(len(sql(EDITED).split()), 10)
        for name in (READ, SPLIT):
            sql(file(f"UNDO_{name}"))
        self.assertEqual((sql(FUNCTIONS), sql(HORSES)), self.before)


if __name__ == "__main__":
    unittest.main(verbosity=2)
