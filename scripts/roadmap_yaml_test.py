"""Unit tests for .blueprint/roadmap schema, order, parked=0, and tracker parity."""

from __future__ import annotations

import tempfile
import unittest
from pathlib import Path
from unittest import mock

import roadmap_yaml as road


class RoadmapYamlTests(unittest.TestCase):
    def test_live_yaml_schema_and_parity(self):
        self.assertEqual(road.problems(), [])

    def test_every_item_has_required_fields(self):
        _, items = road.load_items()
        self.assertGreater(len(items), 0)
        for raw in items:
            for field in road.NEED:
                self.assertTrue(raw.get(field) not in (None, ""), f"{raw.get('id')} missing {field}")
            if raw.get("kind") == "story":
                self.assertTrue(raw.get("parent"))

    def test_ids_and_orders_are_unique(self):
        _, items = road.load_items()
        ids = [i["id"] for i in items]
        orders = [i["order"] for i in items]
        self.assertEqual(len(ids), len(set(ids)))
        self.assertEqual(len(orders), len(set(orders)))

    def test_zero_parked_items(self):
        _, items = road.load_items()
        parked = [i["id"] for i in items if "park" in f"{i.get('status')} {i.get('state')}".lower()]
        self.assertEqual(parked, [])

    def test_done_live_rows_are_yaml_done_live(self):
        _, items = road.load_items()
        self.assertEqual(road.live_problems(items), [])

    def test_s_0_04_01_is_done_live_with_pr_47(self):
        _, items = road.load_items()
        row = next(i for i in items if i["id"] == "S-0-04-01")
        self.assertEqual(row["status"], "done")
        self.assertEqual(row["state"], "live")
        self.assertTrue(any("pull/47" in str(e) for e in (row.get("evidence") or [])))

    def test_duplicate_id_is_a_problem(self):
        idx = {"files": ["p0"], "lanes": {k: k for k in road.LANES}}
        items = [
            {"id": "E-0-01", "kind": "epic", "order": 1, "parallel_group": "lane-road",
             "lane": "road", "title": "A", "status": "todo", "state": "not_started"},
            {"id": "E-0-01", "kind": "epic", "order": 2, "parallel_group": "lane-road",
             "lane": "road", "title": "B", "status": "todo", "state": "not_started"},
        ]
        found = road.schema_problems(idx, items)
        self.assertTrue(any("duplicate id" in line for line in found))

    def test_bad_parent_is_a_problem(self):
        idx = {"files": ["p0"], "lanes": {k: k for k in road.LANES}}
        items = [
            {"id": "S-0-01-01", "kind": "story", "parent": "E-9-99", "order": 1,
             "parallel_group": "lane-road", "lane": "road", "title": "A",
             "status": "todo", "state": "not_started"},
        ]
        found = road.schema_problems(idx, items)
        self.assertTrue(any("parent" in line for line in found))

    def test_parked_status_is_refused(self):
        idx = {"files": ["p0"], "lanes": {k: k for k in road.LANES}}
        items = [
            {"id": "E-0-01", "kind": "epic", "order": 1, "parallel_group": "lane-road",
             "lane": "road", "title": "A", "status": "parked", "state": "not_started"},
        ]
        found = road.schema_problems(idx, items)
        self.assertTrue(any("parked" in line or "status parked" in line for line in found))

    def test_missing_yaml_dir_fails_load(self):
        with tempfile.TemporaryDirectory() as tmp:
            with mock.patch.object(road, "ROADMAP", Path(tmp)):
                with self.assertRaises(OSError):
                    road.load_items()


if __name__ == "__main__":
    unittest.main()
