#!/usr/bin/env python3
"""Each class says its rules with where they came from; a rule nobody states is missing, never made up;
  the undo works.
Made-up rows on a scratch Postgres; the database is wiped first.
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 class_rules_test.py"""

import json
import os
import unittest

from class_kinds_test import BEFORE
from class_kinds_test import FILE as KINDS
from no_times_test import BODIES, text
from prca_test import FILE as PRCA
from prca_test import LIKE_LIVE
from scratch import apply, build, call, seed, sql

FILE = "20261224_records_15_class_rules.sql"
FEES = "raw.example.test/fees"
# source, class as printed: what each rule should say
CLASSES = [
    ("SaddleBook", "112 - Youth 4D, 17 & Under 2D", {"who": "Youth", "rider_age": "17 & under", "divisions": "4"}),
    ("SaddleBook", "500 - $500 Added Open 4D (1 second splits) 1D", {"added_money": "$500", "splits": "1 second"}),
    (
        "SaddleBook",
        "300 - Adult 3D (time carries if entered Open) NT",
        {"carry_over": "Time carries if entered in open"},
    ),
    ("SaddleBook", "200 - 15/50 4D NON-CARRY OVERS 1D", {"carry_over": "No"}),
    ("SaddleBook", "900 - Incentive (MOCKA Members Only) 2D", {"who": "Mocka members only"}),
    ("SaddleBook", "7 - Open 4D - 100% Payback 1D", {"payout": "100% paid back"}),
    ("SGP", "Barrel Race - Futurity", {"horse_age": "Futurity horse"}),
    ("BBR", "4 &5 yo Futurity Results", {"horse_age": "4 &5 years old"}),
    ("SaddleBook", "600 - Open 5D - Roll Only 1D", {"carry_over": "Roll only"}),
    ("NextGen", "Youth 3D | Youth 3D | R1", {"entry_fee": "$25", "divisions": "3"}),
    ("NextGen", "Youth 3D - 1D", {"entry_fee": "$25", "added_money": None}),
    (
        "BarrelEntryPro",
        "Open",
        {"entry_fee": "$35.50", "splits": "2D 0.5 s, 3D 1 s", "payout": "70% paid back, 2 places", "divisions": "4"},
    ),
    ("SGP", "Barrel Race - Plain", {"entry_fee": None, "divisions": None, "splits": None, "payout": None}),
]
ADD = """insert into barrel_db.results (source_platform, source_event_id, source_result_id, event_date,
  class_name, rider_name, rider_key, time_sec)
select x->>0, 'rule1', 'k' || o, '2024-05-01', x->>1, 'Mock Ruled', 'mock ruled', 15 + o / 10.0
from json_array_elements(:'rows'::json) with ordinality a(x, o);
insert into barrel_db.results (source_platform, source_event_id, class_name, rider_name, rider_key, time_sec)
values ('SGP', 'rule1', 'Barrel Race - Exhibitions', 'Mock Ruled', 'mock ruled', 16);
create table raw.classes (event_id text, class text, source_platform text, entry_fee text, added_money text,
  source_url text);
insert into raw.classes values ('rule1', 'Youth  3D', 'NextGen', '25.00', '0', 'raw.example.test/fees'),
  ('rule2', 'Youth 3D', 'NextGen', '99', null, 'raw.example.test/other');
create table raw.barrelentrypro_classes (event_id text, class_name text, entry_fee numeric,
  added_money numeric, producer_retain_pct numeric,
  num_divisions int, places_paid int, time_splits jsonb, source_url text);
insert into raw.barrelentrypro_classes values ('rule1', 'Open', 35.5, 0, 30, 4, 2, '{"2D": 0.5, "3D": 1}',
  'raw.example.test/bep')"""


@unittest.skipUnless(os.environ.get("NAMES_DB_URL"), "needs NAMES_DB_URL (a scratch database that may be wiped)")
class ClassRulesTest(unittest.TestCase):
    def setUp(self):
        sql("drop schema if exists records cascade")
        build()
        sql(LIKE_LIVE)
        seed()
        apply()
        sql(ADD, rows=json.dumps(CLASSES))
        for file in [*BEFORE, KINDS, PRCA]:
            sql(f"begin;\n{text(file)}\ncommit;")
        self.state = sql(BODIES)
        sql(f"begin;\n{text(FILE)}\ncommit;")
        self.rows = {r["class_name"]: r for r in call("horsegpt_class_rules", "k", "barrel", "rule1")}

    def test_each_rule_is_read(self):
        said = {(name, r["kind"]): r["says"] for name, row in self.rows.items() for r in row["rules"]}
        for _, name, rules in CLASSES:
            for kind, says in rules.items():
                with self.subTest(f"{name}: {kind}"):
                    self.assertEqual(said.get((name, kind)), says)

    def test_a_rule_says_where_it_came_from(self):
        (fee,) = [r for r in self.rows["Youth 3D - 1D"]["rules"] if r["kind"] == "entry_fee"]
        self.assertEqual((fee["source"], fee["source_url"]), ("class list", FEES))

    def test_missing_rules_carry_the_question(self):
        gaps = self.rows["Barrel Race - Plain"]["missing"]
        self.assertEqual({r["kind"] for r in gaps}, {"who", "entry_fee", "divisions", "splits", "payout"})
        self.assertTrue(all(r["ask"].endswith("?") for r in gaps))

    def test_practice_has_no_rules_and_a_stranger_gets_none(self):
        self.assertNotIn("Barrel Race - Exhibitions", self.rows)
        with self.assertRaisesRegex(RuntimeError, "not allowed"):
            call("horsegpt_class_rules", "wrong", "barrel", "rule1")

    def test_undo(self):
        sql(text(f"UNDO_{FILE}"))
        self.assertEqual(sql(BODIES), self.state)
        sql(text(f"UNDO_{PRCA}"))


if __name__ == "__main__":
    unittest.main(verbosity=2)
