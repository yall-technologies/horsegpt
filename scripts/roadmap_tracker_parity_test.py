"""Unit tests for tracker/YAML parity: phases, orphans, and no hardcoded counts."""

from __future__ import annotations

import tempfile
import unittest
from pathlib import Path
from unittest import mock

import roadmap_tracker_parity as parity


class ParityTests(unittest.TestCase):
    def test_live_yaml_matches_seed_and_tracker(self):
        self.assertEqual(parity.problems(), [])

    def test_every_yaml_phase_has_items_and_seed_rows(self):
        phases, items = parity.yaml_items()
        seed = parity.seed_items()
        self.assertGreater(len(phases), 0)
        seed_phases = {row["phase"] for row in seed}
        for phase in phases:
            self.assertIn(phase, seed_phases)
            self.assertTrue(any(item.get("phase") == phase for item in items))

    def test_zero_orphan_items_between_yaml_and_seed(self):
        _, items = parity.yaml_items()
        yaml_ids = {str(item.get("id")) for item in items}
        seed_ids = {row["id"] for row in parity.seed_items()}
        self.assertEqual(yaml_ids, seed_ids)

    def test_tracker_derives_phases_and_has_tablist(self):
        self.assertEqual(parity.tracker_problems(), [])

    def test_script_does_not_hardcode_story_or_phase_counts(self):
        text = Path(parity.__file__).read_text()
        self.assertNotRegex(text, r"assert.+\b909\b")
        self.assertNotRegex(text, r"len\([^)]+\)\s*==\s*\d+")
        self.assertIn("phasesFromRows", (parity.TRACKER / "domain" / "roadmap-view.ts").read_text())

    def test_missing_yaml_is_a_problem(self):
        with tempfile.TemporaryDirectory() as tmp:
            missing = Path(tmp)
            with mock.patch.object(parity, "ROADMAP", missing):
                found = parity.problems()
        self.assertTrue(any("roadmap.yaml" in line for line in found))

    def test_hardcoded_phase_list_is_refused(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            tracker = root / "admin-studio"
            (tracker / "domain").mkdir(parents=True)
            (tracker / "components").mkdir()
            (tracker / "domain" / "roadmap-view.ts").write_text("export function phasesFromRows() { return []; }\n")
            (tracker / "components" / "roadmap-page.tsx").write_text("phasesFromRows(rows)\n")
            (tracker / "components" / "roadmap-tablist.tsx").write_text('role="tablist"\n')
            (tracker / "components" / "roadmap-board.tsx").write_text('const PHASES = ["P0", "P1", "P2"];\n')
            with mock.patch.object(parity, "TRACKER", tracker), mock.patch.object(parity, "ROOT", root):
                found = parity.tracker_problems()
        self.assertTrue(any("hardcoded phase list" in line for line in found))


if __name__ == "__main__":
    unittest.main()
