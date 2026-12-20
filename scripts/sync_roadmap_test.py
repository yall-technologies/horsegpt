"""Unit tests for YAML -> horsegpt.roadmap_items sync: idempotency, drift, DONE_LIVE protection."""

from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path

import sync_roadmap as sync


def sample_db(want: list[dict]) -> list[dict]:
    rows = []
    for row in want:
        item = {k: row[k] for k in ("item_id", *sync.CATALOG, "source_citation")}
        item["status"] = "APPROVED_FOR_BUILD"
        for key in sync.PROTECTED:
            item[key] = False if key != "live_commit_sha" else None
        rows.append(item)
    return rows


class SyncRoadmapTests(unittest.TestCase):
    def setUp(self):
        self.want = sync.desired_rows()
        self.assertGreater(len(self.want), 0)

    def test_desired_rows_cover_every_yaml_id(self):
        _, items = sync.road.load_items()
        self.assertEqual({r["item_id"] for r in self.want}, {str(i["id"]) for i in items})

    def test_check_reports_missing_rows(self):
        problems, _pending = sync.drift(self.want, [])
        self.assertTrue(any(line.startswith("missing in database:") for line in problems))

    def test_check_reports_catalog_drift(self):
        have = sample_db(self.want)
        have[0]["title"] = "stale title"
        problems, _pending = sync.drift(self.want, have)
        self.assertTrue(any("title yaml=" in line for line in problems))

    def test_apply_is_idempotent(self):
        first = sync.apply_plan(self.want, [])
        second = sync.apply_plan(self.want, first)
        self.assertEqual(sync.plan(self.want, first)["inserts"], [])
        self.assertEqual(sync.plan(self.want, first)["updates"], [])
        self.assertEqual(
            [{k: r[k] for k in ("item_id", *sync.CATALOG)} for r in first],
            [{k: r[k] for k in ("item_id", *sync.CATALOG)} for r in second],
        )

    def test_apply_does_not_clobber_done_live_fields(self):
        have = sample_db(self.want)
        live = next(r for r in have if r["item_id"] == "S-0-04-01")
        live["status"] = "DONE_LIVE"
        live["schema_migrated"] = True
        live["ui_wired"] = True
        live["e2e_tested"] = True
        live["gate_sh_passed"] = True
        live["prod_sha_verified"] = True
        live["live_commit_sha"] = "abcdef1"
        live["title"] = "old title"
        after = sync.apply_plan(self.want, have)
        got = next(r for r in after if r["item_id"] == "S-0-04-01")
        self.assertEqual(got["status"], "DONE_LIVE")
        self.assertTrue(got["schema_migrated"] and got["ui_wired"] and got["e2e_tested"])
        self.assertTrue(got["gate_sh_passed"] and got["prod_sha_verified"])
        self.assertEqual(got["live_commit_sha"], "abcdef1")
        want = next(r for r in self.want if r["item_id"] == "S-0-04-01")
        self.assertEqual(got["title"], want["title"])

    def test_apply_plan_never_lists_protected_columns(self):
        have = sample_db(self.want)
        live = next(r for r in have if r["item_id"] == "S-0-04-02")
        live["status"] = "DONE_LIVE"
        live["live_commit_sha"] = "abcdef1"
        live["title"] = "stale"
        planned = sync.plan(self.want, have)
        changed = {key for row in planned["updates"] for key in row["changes"]}
        self.assertTrue(changed <= set(sync.CATALOG))
        self.assertTrue(changed.isdisjoint(sync.PROTECTED))
        self.assertNotIn("status", changed)
        self.assertNotIn("live_commit_sha", changed)

    def test_cli_check_and_apply_fixture(self):
        with tempfile.TemporaryDirectory() as tmp:
            snap = Path(tmp) / "db.json"
            out = Path(tmp) / "after.json"
            snap.write_text(json.dumps({"items": []}))
            self.assertEqual(sync.main_with(["--check", "--fixture", str(snap)]), 1)
            self.assertEqual(
                sync.main_with(["--apply", "--fixture", str(snap), "--write-fixture", str(out)]),
                0,
            )
            self.assertEqual(sync.main_with(["--check", "--fixture", str(out)]), 0)
            again = Path(tmp) / "again.json"
            self.assertEqual(
                sync.main_with(["--apply", "--fixture", str(out), "--write-fixture", str(again)]),
                0,
            )
            first = json.loads(out.read_text())["items"]
            second = json.loads(again.read_text())["items"]
            self.assertEqual(len(first), len(self.want))
            self.assertEqual(
                [{k: r[k] for k in ("item_id", *sync.CATALOG, "status")} for r in first],
                [{k: r[k] for k in ("item_id", *sync.CATALOG, "status")} for r in second],
            )


if __name__ == "__main__":
    unittest.main()
