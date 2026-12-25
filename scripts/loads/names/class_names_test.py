#!/usr/bin/env python3
"""One column list for results: every part of a class name lands in its own column, and practice is told from a run.
Made-up rows on a scratch Postgres; the database is wiped first.
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 class_names_test.py"""

import json
import os
import unittest

from scratch import ROOT, build, sql

FOLDER = ROOT / "yalls-backend"
FILE = FOLDER / "20261224_records_8_results.sql"
UNDO = FOLDER / f"UNDO_{FILE.name}"
PARTS = "counts sport who ages day session side_pot go_round divisions division".split()
# class name as printed: the parts that are not empty
NAMES = {
    "Saturday Open 5D Results": {"who": "Open", "day": "Saturday", "divisions": 5},
    "Barrel Race - Exhibitions SAT": {"counts": "Exhibition", "sport": "Barrels", "day": "Saturday"},
    "Barrel Race - After Exhibitions": {"counts": "Exhibition", "sport": "Barrels"},
    "Barrel Race - Youth 4D (running order only)": {
        "counts": "Running order",
        "sport": "Barrels",
        "who": "Youth",
        "divisions": 4,
    },
    "High Stake Race 3D": {"divisions": 3},
    "Sunday Warm Up Race 1D": {"day": "Sunday", "division": "1D"},
    "Sunday Warm Up Race NT": {"day": "Sunday"},
    "Friday Warm Up": {"counts": "Warm-up", "day": "Friday"},
    "17 & under Poles 4D 2D": {"sport": "Poles", "ages": "17 & under", "divisions": 4, "division": "2D"},
    "2nd Go 4 YO Futurity Results": {"who": "Futurity", "ages": "4 yo", "go_round": "2"},
    "BBR X-Tra Bonus Results": {"side_pot": "BBR X-Tra, Bonus"},
    "Open AVG": {"who": "Open", "go_round": "Average"},
    "Três Tambores - Aberta Sênior": {"sport": "Barrels", "who": "Senior, Open"},
    "Três Tambores - Potro do Futuro": {"sport": "Barrels", "who": "Futurity"},
    "Senior Horse 3D": {"divisions": 3},
    "Adult 1D": {"who": "Adult", "division": "1D"},
    "2D": {},
    "Derby 1D (Derby)": {"who": "Derby", "division": "1D"},
    "Derby 2D (Derby)": {"who": "Derby", "division": "2D"},
    "Saturday/Sunday Open 4D": {"who": "Open", "day": "Saturday, Sunday", "divisions": 4},
    "Barrel Race - Open 2GO SAT": {"sport": "Barrels", "who": "Open", "day": "Saturday", "go_round": "2"},
    "Incentives - Open 5D SAT Senior 50+": {
        "who": "Senior, Open",
        "ages": "50+",
        "day": "Saturday",
        "side_pot": "Incentive",
        "divisions": 5,
    },
    "Circuit Finals (Barrels)": {"sport": "Barrels"},
    "Barrels (Barrels)": {"sport": "Barrels"},
}
ADD = """insert into barrel_db.results (source_platform, class_name, time_sec)
select 'MOCK', n, case when n like '%Race 1D' then 15 end
from json_array_elements_text(:'names') n"""
READ = """select json_object_agg(printed_name, to_jsonb(c)) from records.class_names c"""
SHAPE = """select md5(string_agg(entity_kind || field_key || label, '' order by entity_kind, field_key)
  || (select pg_get_constraintdef(oid) from pg_constraint where conname = 'fields_entity_kind_check')
  || (select string_agg(p.proname, '' order by p.proname) from pg_proc p where p.pronamespace = 'records'::regnamespace)
  || (select string_agg(relname, '' order by relname) from pg_class
    where relnamespace = 'records'::regnamespace)) from records.fields"""


@unittest.skipUnless(os.environ.get("NAMES_DB_URL"), "needs NAMES_DB_URL (a scratch database that may be wiped)")
class ClassNamesTest(unittest.TestCase):
    def setUp(self):
        sql("drop schema if exists records cascade")
        build()
        sql((FOLDER / "20261219_records_1_registry.sql").read_text())
        self.before = sql(SHAPE)
        sql(ADD, names=json.dumps(list(NAMES)))
        sql(f"begin;\n{FILE.read_text()}\ncommit;")

    def test_each_part_lands_in_its_own_column(self):
        read = json.loads(sql(READ))
        for name, want in NAMES.items():
            with self.subTest(name=name):
                got = {p: read[name][p] for p in PARTS if read[name][p] is not None}
                self.assertEqual(got, {"counts": "Run", **want})

    def test_a_person_can_change_how_a_word_is_read(self):
        sql("update records.class_words set value = 'Little ones', updated_by = 'admin' where id = 'youth'")
        self.assertEqual(sql("select records.read_class_names()"), "1")
        self.assertIn("Little ones", sql(READ))
        self.assertEqual(sql("select count(*) from records.rule_log where table_name = 'class_words'"), "1")
        self.assertEqual(sql("select records.read_class_names()"), "0")

    def test_the_three_horse_names_are_three_fields(self):
        names = sql(
            "select string_agg(field_key, ' ' order by sort) from records.fields "
            "where entity_kind = 'horse' and sort < 40"
        )
        self.assertEqual(names, "printed_name registered_name barn_name")

    def test_the_undo_puts_the_list_back(self):
        sql(UNDO.read_text())
        self.assertEqual(sql(SHAPE), self.before)


if __name__ == "__main__":
    unittest.main(verbosity=2)
