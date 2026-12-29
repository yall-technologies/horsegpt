#!/usr/bin/env python3
"""GitHub's own look at a batch, and finding the bad piece in a red one.
Usage: python3 scripts/harness/batch_checks_test.py"""

import json
import unittest

import batch_checks as bc
import batch_merge as bm
from batch_merge_test import LINE, RULES, World
from pieces import git


class GatesOwnLook(World):
    """What GitHub works out again from the branch itself, whatever the paper claims."""

    def setUp(self) -> None:
        super().setUp()
        self.finished(1, {"web/public/one.png": "a\n"})
        self.finished(2, {"web/public/two.png": "b\n"})
        self.step()
        self.tip = git(self.bare, "rev-parse", LINE).strip()
        self.data = json.loads(git(self.bare, "show", f"{self.tip}:{bc.name_of(LINE)}"))

    def found(self, head: str = "", judge=lambda *_: []) -> str:
        return "\n".join(bc.problems(self.data, LINE, "origin/main", self.root, head or self.tip, judge, RULES))

    def test_an_honest_batch_passes(self) -> None:
        self.assertEqual(self.found(), "")

    def test_one_line_more_is_seen(self) -> None:
        git(self.root, "checkout", "-q", "--detach", self.tip)
        (self.root / "web/public/one.png").write_text("a\nextra\n")
        git(self.root, "commit", "-qam", "x")
        self.assertIn("web/public/one.png is not what main and the pieces give", self.found("HEAD"))

    def test_a_piece_left_out_of_the_paper_is_seen(self) -> None:
        self.data["pieces"].pop()
        self.assertIn("web/public/two.png is not what", self.found())

    def test_a_made_up_score_does_not_help(self) -> None:
        self.data["pieces"][0].update(failed_reviews=None, score=100)
        self.assertIn("may not go live by its score", self.found())

    def test_a_yes_without_a_message_is_refused(self) -> None:
        self.data["pieces"][0].update(approved_by=bc.OWNER, ref="said so")
        self.assertIn("needs the id of the owner's message", self.found())

    def test_each_piece_answers_for_itself(self) -> None:
        self.assertIn("batch: #1: SAAS-001", self.found(judge=lambda *_: ["SAAS-001 x: not answered"]))

    def test_an_empty_or_broken_paper_is_refused(self) -> None:
        for bad in ({}, {"pieces": []}, {"pieces": [{}]}, {"pieces": self.data["pieces"] * 3}):
            self.data = bad
            self.assertTrue(self.found())

    def test_an_ordinary_branch_has_no_paper(self) -> None:
        self.assertIsNone(bc.paper("claude/p1", "origin/main", self.root))
        git(self.root, "checkout", "-q", "--detach", self.tip)
        self.assertEqual(bc.paper(LINE, "origin/main", self.root), self.data)


class Split(unittest.TestCase):
    def test_it_names_the_bad_one_or_the_bad_pair(self) -> None:
        def without(*bad):
            return lambda group: not any(set(b) <= set(group) for b in bad)
        for bad, alone, pairs, clean in (((), [], [], [1, 2, 3, 4]), (({2},), [2], [], [1, 3, 4]),
                                         (({1, 3},), [], [(1, 3)], [2, 4]), (({2}, {1, 3}), [2], [(1, 3)], [4])):
            with self.subTest(bad=bad):
                got = bm.isolate([1, 2, 3, 4], without(*bad))
                self.assertEqual((got["bad"], got["pairs"], got["clean"]), (alone, pairs, clean))
        self.assertEqual(bm.isolate([1, 2], without({1, 2}))["pairs"], [(1, 2)])


if __name__ == "__main__":
    unittest.main()
