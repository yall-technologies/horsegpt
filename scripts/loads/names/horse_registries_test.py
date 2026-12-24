#!/usr/bin/env python3
"""One horse in two registries: 500 made-up horses registered twice and 500 look-alikes.
Runs on a scratch Postgres, which is wiped first.
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 horse_registries_test.py"""

import json
import os
import unittest
from hashlib import sha256
from itertools import batched, product

from scratch import ROOT, apply, build, call, seed, sql

FILE = "20261224_horse_registries.sql"
RUN = "select horsegpt_read.horse_registries()"
PAIRS = """select coalesce(json_agg(json_build_array(slug_a, slug_b, score, reason)), '[]')
from horsegpt_read.ent_maybe_same where kind = 'horse' and status = 'open'"""
DECIDED = "select status from horsegpt_read.ent_maybe_same where slug_a = 'a0001' and slug_b = 'b0001'"
BY_HAND = """insert into horsegpt_read.ent_maybe_same (kind, slug_a, slug_b, reason, score)
values ('horse', 'a0000', 'c0009', 'Found another way', 0.7)"""
HORSES = "select md5(string_agg(h::text, '' order by slug)) from horsegpt_read.ent_horse h"
REGISTRY = "select horsegpt_read.registry_of(:'no', nullif(:'breed', ''))"
PAGES = """create temp table page as select * from json_to_recordset(:'rows')
  r(slug text, name text, sire text, dam text, year int, sex text, breed text, no text);
insert into horsegpt_read.ent_horse
  (slug, name, name_norm, sire_name, dam_name, foal_year, sex, breed, results, sources)
select slug, name, horsegpt_read.ent_norm(name), sire, dam, year, sex, breed, 1,
  jsonb_build_object('barrel', jsonb_build_array(slug)) from page;
insert into barrel_db.horses (horse_key, horse_name, sire, dam, breed, reg_no, results)
select slug, name, sire, dam, breed, no, 1 from page"""
COUNT = 500
BATCH = 200
TARGET = 0.98
SURE = 0.9
FIRST = "Mock Test Zed Sample Trial Demo Proto Dummy Quill Vexil Brindle Fable Ratchet Tundra Lumen".split()
LAST = "Dancer Comet Lantern Voyager Whistle Thunder Pocket Meadow Ledger Harbor Kettle Saddler Orbit Falcon".split()
WORDS = [f"{a} {b}" for a, b in product(FIRST, LAST)]
# the second registration: breed, how its number looks, where its numbers start
SECOND = [
    ("PAINT", "{}", 900_000),
    ("APPALOOSA", "{}", 600_000),
    ("THOROUGHBRED", "{}", 400_000),
    (None, "X0{}", 500_000),
]
NUMBERS = {
    ("5812345", ""): "AQHA",
    ("X0736373", ""): "AQHA appendix",
    ("1069015", "Paint"): "APHA",
    ("1069015", ""): "",
    ("P123987", ""): "ABQM",
    ("AQHA", "Quarter Horse"): "",
    ("999999", "Paint"): "",
}


def file(name: str) -> str:
    return (ROOT / "yalls-backend" / name).read_text()


def roll(size: int, *key: object) -> int:
    """The same number every run for the same key."""
    return int(sha256(repr(key).encode()).hexdigest(), 16) % size


def words(*key: object) -> str:
    return WORDS[roll(len(WORDS), *key)]


def slip(text: str) -> str:
    """What a second registry or a show office does to a spelling: drops a space or a letter, or doubles one."""
    at = 2 + roll(len(text) - 3, text)
    ways = (text.replace(" ", ""), text[:at] + text[at + 1 :], text[:at] + text[at] + text[at:])
    return ways[roll(len(ways), "way", text)]


def twice(i: int) -> list[dict]:
    """One horse registered twice, often with a spelling slip or a gap, and a horse that only looks like it."""
    breed, shape, start = SECOND[i % len(SECOND)]
    first = {
        "slug": f"a{i:04}",
        "name": f"{WORDS[i % len(WORDS)]} {i}q",
        "sire": f"{words('sire', i)} Sire",
        "dam": f"{WORDS[-1 - i % len(WORDS)]} Dam{i}",
        "year": 2005 + roll(18, "year", i),
        "sex": ("mare", "gelding")[roll(2, "sex", i)],
        "breed": "QUARTER HORSE",
        "no": str(5_000_000 + i * 7),
    }
    second = first | {"slug": f"b{i:04}", "breed": breed, "no": shape.format(start + i * 7)}
    match i % 10:
        case 1 | 2:
            second["name"] = slip(first["name"])
        case 3:
            second["sire"] = slip(first["sire"])
        case 4:
            second["dam"] = None
        case 5:
            second["dam"] = slip(first["dam"])
        case 6 | 7:
            second["year"] = None
    other = second | {"slug": f"c{i:04}", "year": first["year"], "no": shape.format(start + 200_003 + i * 7)}
    other |= {k: first[k] for k in ("sire", "dam")} | {"name": f"{words('sib', i)} {i}z"}
    match i % 4:
        case 0:  # a full sister or brother, one year on
            other["year"] += 1
        case 1:  # a namesake with other parents
            other |= {"name": first["name"], "sire": f"{words('s2', i)} Else", "dam": f"{words('d2', i)} Else{i}"}
        case 2:  # a half brother out of the same dam
            other["sire"] = f"{words('s3', i)} Else"
        case 3:  # a twin by embryo, of the other sex
            other["sex"] = {"mare": "gelding", "gelding": "mare"}[first["sex"]]
    return [first, second, other]


@unittest.skipUnless(os.environ.get("NAMES_DB_URL"), "needs NAMES_DB_URL (a scratch database that may be wiped)")
class HorseRegistriesTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        build()
        seed()
        apply()
        sql("alter table barrel_db.horses add column if not exists reg_no text")
        for rows in batched((page for i in range(COUNT) for page in twice(i)), BATCH):
            sql(PAGES, rows=json.dumps(rows))
        cls.real = {(f"a{i:04}", f"b{i:04}") for i in range(COUNT)}
        cls.before = sql(HORSES)
        sql(f"begin;\n{file(FILE)}\ncommit;")
        sql(RUN)
        cls.pairs = {(a, b): (float(score), why) for a, b, score, why in json.loads(sql(PAIRS))}

    def test_finds_the_horses_registered_twice_and_no_look_alike(self):
        sure = {p for p, (score, _) in self.pairs.items() if score > SURE}
        right = len(sure & self.real)
        print(f"\n{len(sure)} sure pairs, {right} right: precision {right / len(sure):.3f}, recall {right / COUNT:.3f}")
        self.assertGreater(right / len(sure), TARGET)
        self.assertGreater(right / COUNT, TARGET)

    def test_the_reason_names_both_registries(self):
        same = "Same name, same sire, same dam, same foal year, registered with AQHA and APHA"
        self.assertEqual(self.pairs["a0000", "b0000"][1], same)
        shown = [r["reason"] for r in call("horsegpt_entity_pairs", "admin", "horse", "open", 200, 0)]
        self.assertTrue(any("registered with AQHA and Jockey Club" in r for r in shown))

    def test_a_number_says_which_registry(self):
        for (no, breed), want in NUMBERS.items():
            with self.subTest(no=no, breed=breed):
                self.assertEqual(sql(REGISTRY, no=no, breed=breed), want)

    def test_running_again_changes_nothing_and_a_decision_stays(self):
        call("horsegpt_entity_maybe_same_decide", "admin", "horse", "a0001", "b0001", "different", "tester")
        again = json.loads(sql(RUN))
        self.assertEqual((again["added_or_changed"], again["left_the_list"]), (0, 0))
        self.assertEqual(sql(DECIDED), "different")
        self.assertEqual(sql(HORSES), self.before)

    def test_undo_takes_only_its_own_pairs(self):
        sql(BY_HAND)
        sql(f"begin;\n{file('UNDO_' + FILE)}\ncommit;")
        left = {(a, b): why for a, b, _, why in json.loads(sql(PAIRS))}
        self.assertEqual(left.get(("a0000", "c0009")), "Found another way")
        self.assertFalse(left.keys() & self.real)
        self.assertEqual(sql(HORSES), self.before)


if __name__ == "__main__":
    unittest.main()
