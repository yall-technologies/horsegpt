#!/usr/bin/env python3
"""A class name that arrives after the first reading is read by the nightly job, before the race counts are.
Made-up rows on a scratch Postgres; the database is wiped first.
Usage: NAMES_DB_URL=postgresql://postgres@localhost/scratch python3 nightly_classes_test.py"""

import os
import unittest

import class_rules_test as rules
from no_times_test import BODIES, text
from scratch import sql

FILE = "20261224_records_18_nightly_classes.sql"
NEW = """insert into barrel_db.results (source_platform, source_event_id, class_name, rider_name, rider_key, time_sec)
values ('SGP', 'late1', 'Mocktown Exhibitions', 'Mock Late', 'mock late', 16),
  ('NextGen', 'late1', 'Mocktown Youth 3D - 1D', 'Mock Late', 'mock late', 17)"""
KIND = "select counts from records.class_names where printed_name = 'Mocktown Exhibitions'"
RULES = "select count(*) from records.class_rules where class_key like 'mocktown youth%'"
JOB = "select command from cron.job where jobname = 'horsegpt-classes'"


@unittest.skipUnless(os.environ.get("NAMES_DB_URL"), "needs NAMES_DB_URL (a scratch database that may be wiped)")
class NightlyClassesTest(unittest.TestCase):
    def setUp(self):
        rules.ClassRulesTest.setUp(self)
        self.state = sql(BODIES)
        sql(f"begin;\n{text(FILE)}\ncommit;")

    def test_the_job_reads_new_classes(self):
        sql(NEW)
        self.assertEqual([sql(KIND), sql(RULES)], ["", "0"])
        for _ in range(2):  # a second night changes nothing
            sql(sql(JOB))
            self.assertEqual(sql(KIND), "Exhibition")
            self.assertNotEqual(sql(RULES), "0")

    def test_undo(self):
        sql(text(f"UNDO_{FILE}"))
        self.assertEqual([sql(BODIES), sql(JOB)], [self.state, ""])


if __name__ == "__main__":
    unittest.main(verbosity=2)
