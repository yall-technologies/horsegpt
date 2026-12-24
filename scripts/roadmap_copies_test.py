"""Unit tests for the tracker and git roadmap comparison."""

from __future__ import annotations

import unittest

import roadmap_copies as copies

TAB = [
    "A note above the table",
    "Order,ID,Level,What,Status",
    '1,E-1-01,EPIC,"Barn, and more",doing',
    "2,S-1-01-01,story,First,done",
    "3,S-1-01-02,story,Second,todo",
]
GIT = [
    {"id": "E-1-01", "status": "todo"},
    {"id": "S-1-01-01", "status": "done"},
    {"id": "S-1-01-02", "status": "todo"},
]


class CopiesTests(unittest.TestCase):
    def test_same_lists_agree(self):
        self.assertEqual(copies.compare(GIT, copies.tracker_rows(TAB)), ([], []))

    def test_an_item_missing_from_git_is_a_failure(self):
        lost, _ = copies.compare(GIT[:-1], copies.tracker_rows(TAB))
        self.assertEqual(lost, ["S-1-01-02: on the tracker, not in .blueprint/roadmap"])

    def test_an_item_missing_from_the_tracker_is_a_failure(self):
        lost, _ = copies.compare(GIT, copies.tracker_rows(TAB[:-1]))
        self.assertEqual(lost, ["S-1-01-02: in .blueprint/roadmap, not on the tracker"])

    def test_done_on_one_list_only_is_listed(self):
        git = [*GIT[:-1], {"id": "S-1-01-02", "status": "done"}]
        lost, differ = copies.compare(git, copies.tracker_rows(TAB))
        self.assertEqual(lost, [])
        self.assertEqual(differ, ["S-1-01-02: .blueprint/roadmap says done, the tracker says todo"])

    def test_an_item_listed_twice_is_refused(self):
        with self.assertRaises(ValueError):
            copies.tracker_rows([*TAB, TAB[-1]])

    def test_a_tab_without_the_columns_gives_nothing(self):
        self.assertEqual(copies.tracker_rows(["a,b", "1,S-1-01-01"]), {})


if __name__ == "__main__":
    unittest.main()
