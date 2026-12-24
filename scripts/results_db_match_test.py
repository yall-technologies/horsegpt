"""Tests for results_db_match.py: the comparisons always, the two questions when DATABASE_URL is set."""

import os
import unittest

import yaml
from results_db_match import STATE, ask, change_files, health_misses, list_misses, structure_misses

STATE_NONE = {"entry_without_file": [], "file_without_entry": [], "waiting": []}
WELL = {"open_alerts": {}, "late_pulls": 0, "last_pull": "2026-12-24", "jobs_seen": 3, "failed_jobs": []}


class ResultsDbMatchTest(unittest.TestCase):
    def test_a_change_made_by_hand_or_never_applied_is_named(self):
        self.assertEqual(len(list_misses({"a", "b"}, {"b", "c"}, STATE_NONE)), 2)
        self.assertEqual(list_misses({"a"}, {"a"}, STATE_NONE), [])

    def test_old_gaps_pass_and_a_closed_gap_must_come_off_the_list(self):
        old = {"entry_without_file": ["c"], "file_without_entry": ["a"], "waiting": ["w"]}
        self.assertEqual(list_misses({"a", "w"}, {"c"}, old), [])
        self.assertEqual(len(list_misses({"a", "c", "w"}, {"c", "a", "w"}, old)), 3)

    def test_any_change_of_structure_is_a_miss(self):
        self.assertEqual(structure_misses({"x": 1}, {"x": 1}), [])
        self.assertEqual(len(structure_misses({"x": 2, "new": 1}, {"x": 1, "gone": 1})), 3)

    def test_alerts_late_pulls_and_failed_jobs_are_misses(self):
        self.assertEqual(health_misses(WELL), [])
        ill = {**WELL, "open_alerts": {"zero_rows": 2}, "late_pulls": 4, "failed_jobs": ["nightly"]}
        self.assertEqual(len(health_misses(ill)), 3)

    def test_jobs_hidden_from_the_login_are_a_miss_not_a_pass(self):
        self.assertEqual(len(health_misses({**WELL, "jobs_seen": 0})), 1)

    def test_the_saved_state_names_only_files_that_exist(self):
        state = yaml.safe_load(STATE.read_text())
        self.assertEqual(set(state["file_without_entry"] + state["waiting"]) - change_files(), set())

    @unittest.skipUnless(os.environ.get("DATABASE_URL"), "needs a scratch database")
    def test_the_structure_question_runs_and_is_steady(self):
        first = ask(os.environ["DATABASE_URL"], "structure.sql")
        self.assertEqual(first, ask(os.environ["DATABASE_URL"], "structure.sql"))
        self.assertTrue(all(len(s["fingerprint"]) == 32 for s in first.values()))


if __name__ == "__main__":
    unittest.main()
