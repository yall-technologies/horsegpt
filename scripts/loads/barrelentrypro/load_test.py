#!/usr/bin/env python3
"""Proves only finished shows load: rows are add-only, so a show loaded early would keep its empty times.
Usage: python3 scripts/loads/barrelentrypro/load_test.py"""

import contextlib
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import load

DETAILS = dict.fromkeys(load.EVENT_COLS)


def show(event_id, status):
    entry = {"id": f"run-{event_id}", "class_id": "c", "walk_up_rider_name": "Rider", "walk_up_horse_name": "Horse"}
    return {"event_id": event_id, "event": {"name": "Show", "status": status}, "classes": [], "entries": [entry],
            "runs": [], "source_url": "x", "details": {**DETAILS, "event_id": event_id}}


class FinishedOnlyTest(unittest.TestCase):
    def test_only_a_finished_show_loads(self):
        events = [show("done", "complete"), show("live", "live"), {**show("unread", ""), "event": {}}]
        with tempfile.NamedTemporaryFile("w", suffix=".json") as f:
            json.dump({"pulled_at": "2026-01-01T00:00:00+00:00", "events": events}, f)
            f.flush()
            with contextlib.redirect_stdout(io.StringIO()) as out:
                load.main(f.name)
        self.assertIn("run-done", out.getvalue())
        self.assertNotIn("run-live", out.getvalue())
        self.assertNotIn("run-unread", out.getvalue())


if __name__ == "__main__":
    unittest.main()
