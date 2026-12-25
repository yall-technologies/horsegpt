"""Usage: python3 .github/clock/clock_test.py (no network needed)"""

import contextlib
import datetime
import io
import unittest
from pathlib import Path
from unittest import mock

import again
import due
import github
import tick
from times import TIMES

WORKFLOWS = Path(__file__).resolve().parent.parent / "workflows"


def at(text):
    return datetime.datetime.fromisoformat(f"2026-12-{text}+00:00")


class DueTest(unittest.TestCase):
    def test_a_job_is_due_once_for_each_time_that_passed(self):
        for schedule, started, now, want in (
                ("17 * * * *", "25T20:23", "25T21:16", False), ("17 * * * *", "25T20:23", "25T21:17", True),
                ("17 * * * *", "25T21:17", "25T21:50", False), ("0 6 * * *", "24T06:02", "25T05:59", False),
                ("0 6 * * *", "24T06:02", "25T09:00", True), ("0 14 * * 1", "21T14:01", "25T14:30", False),
                ("0 14 * * 1", "21T14:01", "28T14:10", True), ("0 14 * * 1", "21T14:01", "29T15:00", False)):
            with self.subTest(schedule=schedule, started=started, now=now):
                self.assertEqual(due.is_due(schedule, at(started), at(now)), want)

    def test_a_job_that_never_ran_is_due_after_its_time(self):
        self.assertTrue(due.is_due("0 6 * * *", None, at("25T06:00")))
        self.assertFalse(due.is_due("0 14 * * 1", None, at("25T06:00")))

    def test_a_time_it_can_not_read_stops(self):
        for wrong in ("61 * * * *", "0 6 * *", "*/5 * * * *", "0 6 * * MON"):
            with self.subTest(wrong=wrong), self.assertRaises(ValueError):
                due.read(wrong)


class TickTest(unittest.TestCase):
    def run_tick(self, look=False, broken=()):
        started = []

        def start(workflow):
            if workflow in broken:
                raise OSError("refused")
            started.append(workflow)

        with mock.patch.object(github, "last_started", return_value=None), \
                mock.patch.object(github, "start", start), \
                mock.patch.dict(tick.TIMES, {"a.yml": "* * * * *", "b.yml": "* * * * *"}, clear=True), \
                contextlib.redirect_stdout(io.StringIO()):
            return tick.main(look), started

    def test_it_starts_what_is_due_and_only_looks_when_asked(self):
        self.assertEqual(self.run_tick(), (False, ["a.yml", "b.yml"]))
        self.assertEqual(self.run_tick(look=True), (False, []))

    def test_one_that_fails_does_not_hold_up_the_next_and_the_round_turns_red(self):
        self.assertEqual(self.run_tick(broken={"a.yml"}), (True, ["b.yml"]))


class AgainTest(unittest.TestCase):
    def test_a_round_that_did_not_wait_does_not_start_the_next(self):
        self.assertFalse(again.waited(at("25T06:00"), at("25T06:01")))
        self.assertTrue(again.waited(at("25T06:00"), at("25T06:15")))

    def test_a_lost_request_is_tried_again_and_a_lasting_one_turns_red(self):
        for answers, calls in (([OSError("502"), None], 2), ([OSError("502")] * again.TRIES, again.TRIES)):
            with mock.patch.object(github, "start", side_effect=answers) as start, \
                    mock.patch.object(again.time, "sleep"), contextlib.redirect_stdout(io.StringIO()):
                if calls == again.TRIES:
                    self.assertRaises(OSError, again.ask_again)
                else:
                    again.ask_again()
                self.assertEqual(start.call_count, calls)


class TimesTest(unittest.TestCase):
    def test_every_timed_job_can_be_started_and_has_no_second_schedule(self):
        for workflow, schedule in TIMES.items():
            with self.subTest(workflow=workflow):
                due.read(schedule)
                text = (WORKFLOWS / workflow).read_text()
                self.assertIn("\n  workflow_dispatch:", text)
                self.assertNotIn("\n  schedule:", text)

    def test_only_the_clock_has_a_schedule_of_its_own(self):
        with_one = {f.name for f in WORKFLOWS.glob("*.yml") if "\n  schedule:" in f.read_text()}
        self.assertEqual(with_one, {"clock.yml"})


if __name__ == "__main__":
    unittest.main()
