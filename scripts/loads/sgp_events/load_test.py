#!/usr/bin/env python3
"""Proves, on a scratch database, that a class held complete is left whole and one read too early is finished.
Usage: BACKEND_DB_URL=<scratch> python3 scripts/loads/sgp_events/load_test.py (skips without it)"""

import contextlib
import io
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import load

EARLY, DONE, LATER = "2026-01-02T12:00:00+00:00", "2026-01-06T12:00:00+00:00", "2026-01-07T12:00:00+00:00"


def run(rider):
    return {**dict.fromkeys(load.RUN_COLS), "rider_name": rider}


def script(pulled_at, riders):
    """The SQL load.py writes for one show with one class, its last day being Jan 2 2026."""
    event = {"event_id": "t", "year": 2026, "list_date": "01/02/2026", "event_name": "Show",
             "dates_text": "01/02/2026", "venue": None, "city_state": None}
    classes = [{"class_id": "c", "class_name": "Open", "rows": [run(r) for r in riders]}]
    with tempfile.NamedTemporaryFile("w", suffix=".jsonl") as f:
        f.write(json.dumps({"pulled_at": pulled_at, "event": event, "classes": classes}))
        f.flush()
        with contextlib.redirect_stdout(io.StringIO()) as out:
            load.main(f.name)
    return out.getvalue()


@unittest.skipUnless(os.environ.get("BACKEND_DB_URL"), "needs a scratch database")
class HeldClassTest(unittest.TestCase):
    def riders_after(self, *scripts):
        """The riders held after these loads, in a transaction that is always undone."""
        setup = "begin; create schema if not exists raw;" + load.CREATE
        setup += "truncate raw.sgp_events_pull, raw.sgp_runs_pull;"
        read = "select 'riders=' || string_agg(rider_name, ',' order by row_no) from raw.sgp_runs_pull; rollback;"
        done = subprocess.run([os.environ.get("PSQL_BIN", "psql"), os.environ["BACKEND_DB_URL"], "-XAtq", "-v",
                               "ON_ERROR_STOP=1"], input="\n".join([setup, *scripts, read]), text=True,
                              capture_output=True, check=True)
        return done.stdout.split("riders=")[1].strip().split(",")

    def test_a_complete_class_is_never_mixed_with_a_later_reading(self):
        self.assertEqual(self.riders_after(script(DONE, ["Ann", "Bea"]), script(LATER, ["Bea", "Ann", "Cat"])),
                         ["Ann", "Bea"])

    def test_a_class_read_too_early_is_finished(self):
        self.assertEqual(self.riders_after(script(EARLY, ["Ann"]), script(DONE, ["Bea", "Ann", "Cat"])),
                         ["Bea", "Ann", "Cat"])

    def test_a_finished_class_shorter_than_the_early_one_keeps_no_run_twice(self):
        self.assertEqual(self.riders_after(script(EARLY, ["Ann", "Bea", "Cat", "Dee"]), script(DONE, ["Dee", "Ann"])),
                         ["Dee", "Ann"])

    def test_an_empty_finished_list_takes_nothing_away(self):
        self.assertEqual(self.riders_after(script(EARLY, ["Ann", "Bea"]), script(DONE, [])), ["Ann", "Bea"])

    def test_loading_the_same_file_twice_changes_nothing(self):
        self.assertEqual(self.riders_after(script(DONE, ["Ann", "Bea"]), script(DONE, ["Ann", "Bea"])), ["Ann", "Bea"])


if __name__ == "__main__":
    unittest.main()
