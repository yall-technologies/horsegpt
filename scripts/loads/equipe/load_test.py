#!/usr/bin/env python3
"""Proves a team's riders are kept with their team, and that only rows read before the show was over change.
Usage: python3 scripts/loads/equipe/load_test.py (no database or network needed)"""

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import load

SHOW = {
    "id": 5, "pulled_at": "2026-12-25T00:00:00+00:00", "source_url": "u", "horses": [{"id": 9, "name": "Rex"}],
    "meeting": {"id": 5, "name": "A show", "end_on": "2026-12-20"},
    "schedule": {"meeting_classes": [{"id": 1, "name": "Teams", "class_sections": [{"id": 2}]}]},
    "sections": [{"id": 2, "starts": [
        {"id": 10, "club_name": "Club", "team_no": 1, "starts": [{"id": 11, "rider_name": "Ann A"}]},
        {"id": 12, "rider_name": "Bo B"}]}],
}


class EquipeTest(unittest.TestCase):
    def test_team_riders_are_starts_of_their_own(self):
        starts, members = load.starts_and_teams(SHOW)
        self.assertEqual([s["start_id"] for s in starts], [10, 11, 12])
        self.assertEqual({s["class_name"] for s in starts}, {"Teams"})
        self.assertEqual([(m["team_start_id"], m["start_id"], m["team_name"]) for m in members], [(10, 11, "Club")])

    def test_a_row_read_early_is_replaced_and_a_finished_one_is_not(self):
        for statement in load.statements(SHOW):
            self.assertRegex(statement, r"do update set .* where raw\.equipe_\w+\.pulled_at < E'2026-12-22';$")


if __name__ == "__main__":
    unittest.main()
