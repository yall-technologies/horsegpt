"""Unit tests for the roadmap order gate: next-in-sequence, out-of-order, unknown ids, overrides."""

from __future__ import annotations

import os
import unittest
from unittest import mock

import roadmap_order_gate as gate


def row(item_id: str, order: int, lane: str, status: str, group: str = "") -> dict:
    return {
        "id": item_id, "kind": "story", "order": order, "lane": lane,
        "status": status, "parallel_group": group or f"lane-{lane}",
    }


FIXTURE = [
    row("S-0-04-01", 2011, "process", "done"),
    row("S-0-04-02", 2012, "process", "done"),
    row("S-0-04-03", 2013, "process", "todo"),
    row("S-0-04-04", 2014, "process", "todo"),
    row("S-0-04-05", 2015, "process", "todo"),
    row("S-0-02-05", 1013, "road", "todo"),
    row("S-0-02-04", 1012, "road", "blocked"),
]


class OrderGateTests(unittest.TestCase):
    def test_valid_next_in_sequence(self):
        self.assertEqual(gate.problems(["S-0-04-03"], FIXTURE), [])
        self.assertEqual(gate.problems(["S-0-02-04"], FIXTURE), [])

    def test_out_of_order_is_rejected(self):
        bad = gate.problems(["S-0-04-05"], FIXTURE)
        self.assertTrue(any("not next" in line for line in bad))

    def test_unknown_story_id_is_rejected(self):
        bad = gate.problems(["S-9-99-99"], FIXTURE)
        self.assertTrue(any("unknown story id" in line for line in bad))

    def test_done_item_cannot_silently_regress(self):
        bad = gate.problems(["S-0-04-01"], FIXTURE)
        self.assertTrue(any("already done/live" in line for line in bad))

    def test_approved_override_allows_out_of_order(self):
        self.assertEqual(
            gate.problems(
                ["S-0-04-05"], FIXTURE, approved=True,
                reason="Kinnon approved skip", approved_by="kinnon",
            ),
            [],
        )

    def test_override_without_kinnon_is_refused(self):
        bad = gate.problems(
            ["S-0-04-05"], FIXTURE, approved=True,
            reason="please skip ahead", approved_by="claude",
        )
        self.assertTrue(any("approved_by=kinnon" in line for line in bad))

    def test_cli_next_and_unknown(self):
        self.assertEqual(gate.main_with(["--item", "S-0-04-03"]), 0)
        self.assertEqual(gate.main_with(["--item", "S-9-99-99"]), 1)

    def test_branch_name_does_not_add_epic_when_cli_item_is_set(self):
        env = {"GITHUB_HEAD_REF": "feat/e-0-04-roadmap-governance"}
        with mock.patch.dict(os.environ, env, clear=False):
            self.assertEqual(gate.ids_from_branch(env["GITHUB_HEAD_REF"]), [])
            self.assertEqual(gate.declared_ids(["S-0-04-03"]), ["S-0-04-03"])
            self.assertEqual(gate.main_with(["--item", "S-0-04-03"]), 0)

    def test_branch_fallback_only_when_cli_items_are_empty(self):
        env = {"GITHUB_HEAD_REF": "feat/s-0-04-03-roadmap-sync"}
        with mock.patch.dict(os.environ, env, clear=False):
            self.assertEqual(gate.declared_ids([]), ["S-0-04-03"])
            self.assertEqual(gate.declared_ids(["S-0-04-04"]), ["S-0-04-04"])

    def test_doing_story_is_allowed(self):
        rows = FIXTURE + [row("S-0-04-06", 2025, "process", "doing")]
        self.assertEqual(gate.problems(["S-0-04-06"], rows), [])


if __name__ == "__main__":
    unittest.main()
