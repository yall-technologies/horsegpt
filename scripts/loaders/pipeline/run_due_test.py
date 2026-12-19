#!/usr/bin/env python3
"""Proves run_due.pull_since: taken before the pull, kept across the parts of a resumable pull (no database needed).
Usage: python3 scripts/loaders/pipeline/run_due_test.py"""

import datetime
import os
import sys
import tempfile
import time
import unittest
from pathlib import Path
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).parent))
import run_due


class PullSinceTest(unittest.TestCase):
    def test_one_shot_pull_is_before_rows_are_stamped(self):
        since = run_due.pull_since(SimpleNamespace(resumable=False), "/nonexistent/pull.json")
        stamped = datetime.datetime.now(datetime.UTC).isoformat()  # what a loader writes during the pull
        self.assertLessEqual(since, stamped)

    def test_resumable_pull_keeps_its_first_start(self):
        with tempfile.TemporaryDirectory() as tmp:
            rb, path = SimpleNamespace(resumable=True), os.path.join(tmp, "src.pull")
            first = run_due.pull_since(rb, path)
            time.sleep(0.01)
            self.assertEqual(run_due.pull_since(rb, path), first)
            os.remove(path + ".since")  # what run_source does once the pull finishes
            self.assertGreater(run_due.pull_since(rb, path), first)


class TimeLeftTest(unittest.TestCase):
    def test_budget(self):
        now = time.monotonic()
        resumable = SimpleNamespace(resumable=True, max_minutes=600)
        whole = SimpleNamespace(resumable=False, max_minutes=30)
        self.assertGreater(run_due.time_left(now + 3600, resumable), 0)  # a resumable pull takes what is left
        self.assertEqual(run_due.time_left(now + 1200, whole), 0)  # 30 minutes doesn't fit in 20: left for next run
        self.assertEqual(run_due.time_left(now + run_due.LOAD_RESERVE_S + 30, resumable), 0)  # under a minute


class BudgetTest(unittest.TestCase):
    def test_budget_must_be_positive(self):
        for bad in ("0", "-5"):
            os.environ["DATA_PULL_BUDGET_MINUTES"] = bad
            with self.assertRaises(SystemExit):
                run_due.budget_s()
        os.environ["DATA_PULL_BUDGET_MINUTES"] = "45"
        self.assertEqual(run_due.budget_s(), 2700)


class SummariesPendingTest(unittest.TestCase):
    def test_out_of_time_rebuild_stays_pending_then_fails_the_run(self):
        import summaries

        with tempfile.TemporaryDirectory() as tmp:
            past = time.monotonic() - 1  # the run is out of time: nothing touches the database
            self.assertTrue(summaries.finish(set(), past, tmp))  # nothing pending
            results = [summaries.finish({"barrel_db.results"}, past, tmp) for _ in range(summaries.PENDING_RUNS_MAX)]
            self.assertEqual(results[:-1], [True] * (summaries.PENDING_RUNS_MAX - 1))
            self.assertFalse(results[-1])
            self.assertTrue(os.path.exists(os.path.join(tmp, "summaries.pending")))


if __name__ == "__main__":
    unittest.main()
