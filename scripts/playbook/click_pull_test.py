#!/usr/bin/env python3
"""An earlier green run stands in only when it was for this same pull request, and that one and every other its branch
ever had only ever went into main. Every run here has the right files and the right name on it.
Usage: python3 scripts/playbook/click_pull_test.py"""

import unittest
from datetime import timedelta

import click_reuse as cr
import click_reuse_test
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
