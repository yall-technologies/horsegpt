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
import tell
import tick
from times import TIMES, Job, hours

EACH_MINUTE = Job("* * * * *", hours(3))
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

    def test_a_time_it_can_not_read_stops(self):
        for wrong in ("61 * * * *", "0 6 * *", "*/5 * * * *", "0 6 * * MON"):
            with self.subTest(wrong=wrong), self.assertRaises(ValueError):
                due.read(wrong)


class GitHubTest(unittest.TestCase):
    def test_only_the_jobs_own_runs_count_and_an_empty_answer_stops(self):
        rows = [{"id": 3, "event": "push"}, {"id": 2, "event": "schedule"}, {"id": 1, "event": "workflow_dispatch"}]
        with mock.patch.object(github, "read", return_value={"workflow_runs": rows}):
            self.assertEqual([r["id"] for r in github.runs("a.yml")], [2, 1])
        for empty in ([], rows[:1]):
            with mock.patch.object(github, "read", return_value={"workflow_runs": empty}):
                self.assertRaises(ValueError, github.runs, "a.yml")

    def test_a_lost_request_is_tried_again_and_a_lasting_one_stops(self):
        with mock.patch.object(github.time, "sleep"), contextlib.redirect_stdout(io.StringIO()):
            lost_once = mock.Mock(side_effect=[OSError("502"), "answer"])
            self.assertEqual(github.patiently(lost_once), "answer")
            lost = mock.Mock(side_effect=OSError("502"))
            self.assertRaises(OSError, github.patiently, lost)
            self.assertEqual(lost.call_count, github.TRIES)


class TickTest(unittest.TestCase):
    def run_tick(self, look=False, broken=(), off=()):
        started = []

        def start(workflow):
            if workflow in broken:
                raise OSError("refused")
            started.append(workflow)

        with mock.patch.object(github, "runs", return_value=[{"created_at": "2026-12-20T00:00:00Z"}]), \
                mock.patch.object(github, "switched_on", lambda workflow: workflow not in off), \
                mock.patch.object(github, "start", start), \
                mock.patch.dict(tick.TIMES, {"a.yml": EACH_MINUTE, "b.yml": EACH_MINUTE}, clear=True), \
                contextlib.redirect_stdout(io.StringIO()):
            return tick.main(look), started

    def test_it_starts_what_is_due_and_only_looks_when_asked(self):
        self.assertEqual(self.run_tick(), (False, ["a.yml", "b.yml"]))
        self.assertEqual(self.run_tick(look=True), (False, []))

    def test_one_that_fails_does_not_hold_up_the_next_and_the_round_turns_red(self):
        self.assertEqual(self.run_tick(broken={"a.yml"}), (True, ["b.yml"]))

    def test_one_that_is_switched_off_is_left_alone_and_the_round_stays_green(self):
        self.assertEqual(self.run_tick(broken={"a.yml"}, off={"a.yml"}), (False, ["b.yml"]))


class TellTest(unittest.TestCase):
    def sent(self, conclusions, issues=(), look=False, now="25T06:30", on=True):
        """What is sent to GitHub about one job that may be quiet for 3 hours, with runs at 06:00, 05:00 and so on."""
        runs = [{"conclusion": c, "created_at": f"2026-12-25T0{6 - n}:00:00Z",
                 "updated_at": f"2026-12-25T0{6 - n}:00:00Z", "html_url": "https://run"}
                for n, c in enumerate(conclusions)]
        with mock.patch.object(github, "runs", return_value=runs), mock.patch.object(github, "send") as send, \
                mock.patch.object(github, "switched_on", return_value=on), \
                mock.patch.dict(tell.os.environ, {"GITHUB_REPOSITORY_OWNER": "owner"}):
            tell.tell("a.yml", hours(3), list(issues), at(now), look)
        return [call.args for call in send.call_args_list]

    def issue(self, state="open", closed_at=None, by=tell.OURS):
        return {"number": 7, "title": tell.title("a.yml"), "state": state, "closed_at": closed_at,
                "user": {"login": by}}

    def test_a_failure_is_told_once_to_the_owner(self):
        method, path, body = self.sent(["failure"])[0]
        self.assertEqual((method, path, body["assignees"]), ("POST", "/issues", ["owner"]))
        self.assertEqual(self.sent(["failure"], [self.issue()]), [])
        self.assertEqual(self.sent(["failure"], look=True), [])

    def test_a_run_that_was_cancelled_or_is_still_going_says_nothing(self):
        self.assertEqual(len(self.sent([None, "cancelled", "timed_out"])), 1)
        self.assertEqual(self.sent([None, "cancelled", "success"]), [])
        self.assertEqual(self.sent([None]), [])

    def test_a_machine_that_is_off_is_told_when_the_last_good_run_is_too_old(self):
        for runs in ([None, "success"], ["cancelled", "cancelled", "success"], [None, "cancelled"], [None]):
            with self.subTest(runs=runs):
                self.assertEqual(self.sent(runs), [])
                self.assertEqual(len(self.sent(runs, now="28T06:30")), 1)
                self.assertEqual(self.sent(runs, [self.issue()], now="28T06:30"), [])

    def test_waiting_runs_do_not_close_an_issue_before_a_good_one(self):
        self.assertEqual(self.sent([None], [self.issue()]), [])

    def test_one_that_is_switched_off_is_not_told(self):
        self.assertEqual(self.sent(["cancelled", "success"], now="28T06:30", on=False), [])
        self.assertEqual(self.sent(["failure"], on=False), [])

    def test_it_closes_once_the_job_works_again(self):
        self.assertEqual(self.sent(["success", "failure"], [self.issue()]),
                         [("PATCH", "/issues/7", {"state": "closed", "state_reason": "completed"})])
        self.assertEqual(self.sent(["success"], [self.issue("closed", "2026-12-25T01:00:00Z")]), [])

    def test_one_a_person_closed_comes_back_only_for_a_later_failure(self):
        self.assertEqual(self.sent(["failure"], [self.issue("closed", "2026-12-25T07:00:00Z")]), [])
        self.assertEqual(len(self.sent(["failure"], [self.issue("closed", "2026-12-25T05:30:00Z")])), 1)

    def test_a_strangers_issue_of_the_same_name_hides_nothing(self):
        self.assertEqual(len(self.sent(["failure"], [self.issue(by="stranger")])), 1)
        self.assertEqual(self.sent(["success"], [self.issue(by="stranger")]), [])


class AgainTest(unittest.TestCase):
    def test_a_round_that_did_not_wait_does_not_start_the_next(self):
        for waited, code, starts in ((1, 1, 0), (15, 0, 1)):
            asked = datetime.datetime.now(datetime.UTC) - datetime.timedelta(minutes=waited)
            with mock.patch.object(github, "asked_for", return_value=asked), \
                    mock.patch.object(github, "start") as start, contextlib.redirect_stdout(io.StringIO()), \
                    mock.patch.dict(again.os.environ, {"GITHUB_RUN_ID": "1"}):
                self.assertEqual((again.main(), start.call_count), (code, starts))


class TimesTest(unittest.TestCase):
    def test_every_timed_job_can_be_started_and_has_no_second_schedule(self):
        for workflow, job in TIMES.items():
            with self.subTest(workflow=workflow):
                due.read(job.schedule)
                text = (WORKFLOWS / workflow).read_text()
                self.assertIn("\n  workflow_dispatch:", text)
                self.assertNotIn("\n  schedule:", text)

    def test_only_the_clock_has_a_schedule_of_its_own(self):
        with_one = {f.name for f in WORKFLOWS.glob("*.yml") if "\n  schedule:" in f.read_text()}
        self.assertEqual(with_one, {"clock.yml"})


if __name__ == "__main__":
    unittest.main()
