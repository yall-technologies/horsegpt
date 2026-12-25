#!/usr/bin/env python3
"""Proves a show waits until it is over, and only half-read rows are replaced (no database needed).
Usage: python3 scripts/loads/pipeline/settled_test.py"""

import contextlib
import importlib.util
import io
import json
import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import settled

HERE = Path(__file__).parent


def load_sql(site, *records):
    """What a site's load.py writes for these pull records."""
    spec = importlib.util.spec_from_file_location(f"{site}_load", HERE.parent / site / "load.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    with tempfile.NamedTemporaryFile("w", suffix=".jsonl") as f:
        f.write("\n".join(json.dumps(r) for r in records))
        f.flush()
        with contextlib.redirect_stdout(io.StringIO()) as out:
            module.main(f.name)
    return out.getvalue()


class SettledTest(unittest.TestCase):
    def test_a_show_is_over_two_days_after_its_last_day(self):
        text = "Town, TX 12/18/2026 - 12/20/2026"
        self.assertFalse(settled.is_over(text, date(2026, 12, 21)))
        self.assertTrue(settled.is_over(text, date(2026, 12, 22)))
        self.assertTrue(settled.is_over("no day here", date(2026, 12, 21)))

    def test_results_that_go_up_late_are_looked_for_for_a_month(self):
        over = date(2026, 11, 1)
        for day, whole, again in ((20, False, True), (20, True, False)):
            self.assertEqual(settled.wanted(over, date(2026, 11, day), over, whole), again)
        self.assertFalse(settled.wanted(over, date(2026, 12, 2), over, False))

    def test_sgp_replaces_only_rows_read_too_early(self):
        event = {"event_id": "1", "year": 2026, "list_date": "12/20/2026", "event_name": "Show", "dates_text": "",
                 "venue": "", "city_state": ""}
        sql = load_sql("sgp_events", {"pulled_at": "2026-12-25T00:00:00+00:00", "event": event, "classes": []})
        self.assertIn("where raw.sgp_events_pull.pulled_at < E'2026-12-22'", sql)

    def test_wpra_leaves_out_a_rodeo_still_going_on(self):
        row = {"results_kind": "pro_rodeo", "standing_year": 2026, "month": 1, "rodeo_type": "Rodeo", "place": 1,
               "go_name": "1st Go", "rider_name": "Rider", "time_or_score": "15.1", "money": 1.0, "source_url": "x"}
        rows = [{**row, "rodeo_id": "1", "rodeo": "Past, TX 01/01/2020", "line": "past line"},
                {**row, "rodeo_id": "2", "rodeo": "Ahead, TX 01/01/2999", "line": "ahead line"}]
        sql = load_sql("wpra", {"pulled_at": "2026-01-01T00:00:00+00:00", "rows": rows})
        self.assertIn("past line", sql)
        self.assertNotIn("ahead line", sql)


if __name__ == "__main__":
    unittest.main()
