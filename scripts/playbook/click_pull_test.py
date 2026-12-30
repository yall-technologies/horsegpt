#!/usr/bin/env python3
"""An earlier green run stands in only when it was for this same pull request, and that one and every other its branch
ever had only ever went into main. Every run here has the right files and the right name on it.
Usage: python3 scripts/playbook/click_pull_test.py"""

import unittest
from datetime import timedelta

import click_reuse as cr
import click_reuse_test
import saas_proof
from click_reuse_test import NOW


class OtherPullRequest(click_reuse_test.Earlier):
    def test_the_same_commit_in_a_pull_request_into_another_branch(self) -> None:
        """That branch's own web-ci.yml would run, and could leave our name, our job names and a made-up report."""
        self.pulls.append(self.a_pull(4, state="closed"))
        self.events[4] = []
        self.assertEqual(self.answer(), (7, 7))
        for into, state, events in (("other", "open", []), ("other", "closed", []), ("main2", "open", []),
                                    ("main", "open", ["base_ref_changed"]), ("main", "closed", ["base_ref_changed"]),
                                    ("main", "open", ["labeled"] * 100 + ["base_ref_changed"])):
            with self.subTest(into=into, state=state, events=events[-1:]):
                self.pulls[1], self.events[4] = self.a_pull(4, into, state=state), events
                self.assertEqual(self.answer(), (None, None))

    def test_this_pull_request_was_moved_to_main_by_a_person_or_by_github(self) -> None:
        self.assertEqual(self.answer(), (7, 7))
        for moved in ("base_ref_changed", "automatic_base_change_succeeded"):
            for number in (3, 4):
                with self.subTest(moved=moved, number=number):
                    self.pulls[1:] = [self.a_pull(4, state="closed")]
                    self.events[3], self.events[4] = [], []
                    self.assertEqual(self.answer(), (7, 7))
                    self.events[number] = [moved]
                    self.assertEqual(self.answer(), (None, None))

    def test_a_job_link_from_a_moved_pull_request_is_no_proof(self) -> None:
        run = {"event": "pull_request", "head_branch": "work"}
        for event, fine in (("labeled", True), ("base_ref_changed", False), ("automatic_base_change_succeeded", False)):
            def get(path: str, event: str = event) -> list[dict]:
                return [{"event": event}] if "/issues/" in path else [{"number": 3, "base": {"ref": "main"}}]
            with self.subTest(event):
                self.assertEqual(saas_proof.base_problem(run, get) is None, fine)

    def test_a_run_that_was_not_for_this_pull_request_alone(self) -> None:
        good = dict(self.runs[7])
        for other in ({"pull_requests": []}, {"pull_requests": [{"number": 4}]}, {"head_branch": "work2"},
                      {"pull_requests": [{"number": 3}, {"number": 4}]}):
            with self.subTest(other):
                self.runs[7] = good | other
                self.assertEqual(self.answer(), (None, None))

    def test_a_run_from_before_this_pull_request(self) -> None:
        self.pulls[0]["created_at"] = (NOW - timedelta(minutes=59)).isoformat()
        self.assertEqual(self.answer(), (None, None))

    def test_github_does_not_tell_about_pull_requests(self) -> None:
        for silent in ("pulls/3", "pulls?", "issues/"):
            def get(path: str, silent: str = silent) -> object:
                if path.startswith(silent):
                    raise OSError
                return self.ask(path)
            with self.subTest(silent), self.assertRaises(OSError):  # main() then runs every test
                cr.find(next(iter(self.left)), "phone", get, lambda _sha: True, NOW)


if __name__ == "__main__":
    unittest.main()
