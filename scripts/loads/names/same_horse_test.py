#!/usr/bin/env python3
"""Riders answer "is this the same horse?": made-up riders and horses on a scratch Postgres (wiped first).
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 same_horse_test.py"""

import os
import unittest

from scratch import HERE, apply, build, call, one, seed, sql
from shared_horses_test import FUNCTIONS, HORSES, READ, RUN, SPLIT, file, rider, runs, slug

ASK = "20261224_names_16_same_horse.sql"
OLDER = "update horsegpt_read.ent_maybe_same set created_at = now() - interval '73 hours' where kind = 'horse'"
PAIRS = """select count(*) from horsegpt_read.ent_maybe_same
where kind = 'horse' and slug_a in (select slug from horsegpt_read.ent_horse_part)"""


def horse(i: int) -> str:
    return slug(f"8mockball~{rider(i)}")


def asks(*people: str) -> list[dict]:
    return call("horsegpt_entity_same_queue", "k", "{" + ",".join(people) + "}")


def answer(i: int, j: int, says: str, *, key: str = "admin", actor: str = "") -> str:
    """Rider i answers about their own horse and rider j's."""
    text = "select public.horsegpt_entity_same_answer(:'key', array[:'who'], :'mine', :'other', :'says', :'actor')"
    return sql(text, key=key, who=f"r0{i}", mine=horse(i), other=horse(j), says=says, actor=actor or f"member {i}")


def admin_list() -> list[dict]:
    rows = call("horsegpt_entity_pairs", "admin", "horse", "open")
    return [r for r in rows if r["reason"] == "Same barn name, different riders"]


@unittest.skipUnless(os.environ.get("NAMES_DB_URL"), "needs NAMES_DB_URL (a scratch database that may be wiped)")
class SameHorseTest(unittest.TestCase):
    def setUp(self):
        build()
        seed()
        apply(before=SPLIT)
        sql((HERE / "shared_shapes.sql").read_text())
        for name in (SPLIT, READ):
            sql(f"begin;\n{file(name)}\ncommit;")
        self.before = (sql(FUNCTIONS), sql(HORSES))
        sql(f"begin;\n{file(ASK)}\ncommit;")

    def test_only_small_groups_are_asked_and_only_their_riders(self):
        self.assertEqual(sql(PAIRS), "3")  # 8mockball's three horses; not Mockcash's seven
        self.assertEqual({a["other"] for a in asks("r01")}, {horse(2), horse(3)})
        first = asks("r01")[0]
        self.assertEqual((first["mine"], first["my_results"], float(first["score"])), (horse(1), 2, 0.77))
        self.assertRegex(first["other_riders"], r"^Rider[23] Barnsample$")
        self.assertEqual(asks("r04"), [])
        shown = call("horsegpt_entity_maybe_same", "k", "horse", horse(1))
        self.assertEqual({r["slug"] for r in shown}, {horse(2), horse(3)})

    def test_no_from_one_rider_settles_it(self):
        self.assertEqual(answer(1, 2, "different"), "different")
        self.assertEqual({a["other"] for a in asks("r02")}, {horse(3)})
        self.assertEqual(answer(2, 1, "same"), "closed")
        sql(RUN)
        self.assertEqual(one("horsegpt_entity_horse", "k", horse(1))["results"], 2)

    def test_yes_needs_both_riders_then_joins_that_night(self):
        self.assertEqual(answer(1, 2, "same"), "waiting")
        self.assertEqual(answer(1, 2, "same", actor="member 1"), "waiting")  # saying it twice is still one person
        self.assertEqual({a["other"] for a in asks("r01")}, {horse(3)})
        sql(RUN)
        self.assertEqual(one("horsegpt_entity_horse", "k", horse(1))["results"], 2)
        self.assertEqual(answer(2, 1, "same"), "same")
        self.assertEqual((answer(3, 2, "same"), answer(2, 3, "same")), ("waiting", "same"))  # a chain: 1-2 and 2-3
        sql(RUN)
        pages = [one("horsegpt_entity_horse", "k", horse(i)) for i in (1, 2, 3)]
        self.assertEqual(pages, [pages[0]] * 3)
        self.assertEqual(pages[0]["results"], 6)
        self.assertEqual(
            {r["rider_ref"] for r in runs(pages[0]["sources"]["barrel"][0])}, {rider(i) for i in (1, 2, 3)}
        )
        self.assertEqual(asks("r01", "r02", "r03"), [])
        same = sql(HORSES)
        sql(RUN)
        self.assertEqual(sql(HORSES), same)

    def test_nobody_answers_for_a_horse_they_do_not_ride(self):
        for bad in (lambda: answer(4, 1, "same"), lambda: answer(1, 2, "same", key="k"), lambda: answer(1, 2, "maybe")):
            with self.assertRaises(RuntimeError):
                bad()
        text = "select public.horsegpt_entity_same_answer('admin', array['r04'], :'m', :'o', 'same', 'x')"
        with self.assertRaisesRegex(RuntimeError, "NOT_YOUR_HORSE"):
            sql(text, m=horse(1), o=horse(2))
        self.assertEqual(answer(1, 2, "same", actor="one"), "waiting")
        self.assertEqual(
            answer(2, 1, "same", actor="one"), "waiting"
        )  # one account that holds both rider pages is one voice

    def test_admin_sees_it_after_the_riders_had_their_time(self):
        self.assertEqual(admin_list(), [])
        answer(1, 2, "same")
        sql(OLDER)
        rows = admin_list()
        self.assertEqual(len(rows), 3)
        self.assertIn("Rider1 Barnsample says it is the same horse", [r["held_back"] for r in rows])
        self.assertTrue(call_decide(1, 2, "same"))
        sql(RUN)
        self.assertEqual(one("horsegpt_entity_horse", "k", horse(1))["results"], 4)
        call_decide(1, 2, "different")
        sql(RUN)
        self.assertEqual([one("horsegpt_entity_horse", "k", horse(i))["results"] for i in (1, 2)], [2, 2])

    def test_undo(self):
        answer(1, 2, "same")
        with self.assertRaisesRegex(RuntimeError, "people have answered"):
            sql(file(f"UNDO_{ASK}"))
        sql("delete from horsegpt_read.ent_same_answer")
        sql(file(f"UNDO_{ASK}"))
        self.assertEqual((sql(FUNCTIONS), sql(HORSES), sql(PAIRS)), (*self.before, "0"))


def call_decide(i: int, j: int, says: str) -> bool:
    text = "select public.horsegpt_entity_maybe_same_decide('admin', 'horse', :'a', :'b', :'says', 'admin')"
    return sql(text, a=horse(i), b=horse(j), says=says) == "t"


if __name__ == "__main__":
    unittest.main(verbosity=2)
