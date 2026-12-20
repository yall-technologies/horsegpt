#!/usr/bin/env python3
"""End to end: a fixture site pulled and loaded by run_due.run_source against a scratch yalls-backend made by
scripts/yalls_backend_replay.sh. New rows are measured and pass; a repeat pull of the same rows raises no alert;
new rows with a blank field raise quality_failed;
a clean load after that closes the alert. Needs psql and BACKEND_DB_URL pointing at that scratch database.
Usage: BACKEND_DB_URL=postgresql://.../replay_scratch PSQL_BIN=psql python3 run_due_e2e_test.py"""

import json
import os
import sys
import tempfile
import textwrap
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import db
import run_due
import runbook

RUNBOOK = """slug: e2e_fixture
name: E2E fixture
url: https://example.invalid
login: none
steps: [Test only.]
pull: {script: pull.py, resumable: false, max_minutes: 1}
records: rows.*
expected_fields: [name]
normal: {min_rows: 1}
"""
PULL = """import datetime, json, os, sys
rows = json.loads(os.environ["E2E_ROWS"])
at = datetime.datetime.now(datetime.UTC).isoformat()
json.dump({"rows": [dict(r, pulled_at=at) for r in rows]}, open(sys.argv[1], "w"))
"""
LOAD = """import json, sys
sys.path.insert(0, %r)
import sqllit
rows = json.load(open(sys.argv[1]))["rows"]
print("create table if not exists raw.e2e_rows (id int primary key, name text, source_url text not null,"
      " pulled_at timestamptz not null);")
values = ",\\n".join(f"({r['id']}, {sqllit.lit(r['name'])}, 'x', {sqllit.lit(r['pulled_at'])})" for r in rows)
print("insert into raw.e2e_rows (id, name, source_url, pulled_at) values\\n" + values + "\\non conflict do nothing;")
"""
SETUP = """insert into pipeline.sources (slug, name, url, kind, login, rank, repull_every, fields_wanted)
values ('e2e_fixture', 'E2E', 'https://example.invalid', 'test', 'none', 999, '1 day', 'name')
on conflict do nothing;
insert into pipeline.quality_rules (source_slug, field, min_fill_pct, note) values ('e2e_fixture', 'name', 90, 't')
on conflict do nothing;"""
OPEN = "select count(*) from pipeline.alerts where source_slug = 'e2e_fixture' and resolved_at is null"
RUN_STATUS = "select status || '|' || coalesce(note, '') from pipeline.load_runs where source_slug = 'e2e_fixture'"


@unittest.skipUnless(os.environ.get("BACKEND_DB_URL"), "needs BACKEND_DB_URL (a scratch replay database)")
class RunSourceTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        site = Path(self.tmp.name) / "e2e"
        site.mkdir()
        (site / "runbook.yaml").write_text(RUNBOOK)
        (site / "pull.py").write_text(PULL)
        (site / "load.py").write_text(textwrap.dedent(LOAD % str(Path(__file__).parent)))
        runbook.LOADERS = run_due.LOADERS = self.tmp.name
        os.environ["PULL_STATE_DIR"] = self.tmp.name
        db.run(SETUP)
        self.limits = run_due.health.settings()

    def tearDown(self):
        self.tmp.cleanup()

    def run_once(self, rows):
        os.environ["E2E_ROWS"] = json.dumps(rows)
        found, _ = run_due.run_source("e2e_fixture", "e2e", self.limits, 60)
        return [kind for kind, _ in found], db.run(RUN_STATUS + " order by id desc limit 1")[0]

    def test_new_rows_pass_then_repeat_is_quiet_then_blank_fails(self):
        rows = [{"id": i, "name": f"horse {i}"} for i in range(1, 11)]
        self.assertEqual(self.run_once(rows), ([], "ok|"))
        self.assertEqual(self.run_once(rows), ([], "ok|no new rows"))
        kinds, status = self.run_once(rows + [{"id": i, "name": ""} for i in range(11, 16)])
        self.assertIn("quality_failed", kinds)
        self.assertEqual(status, "checks_failed|")
        self.assertEqual(db.run(OPEN), ["1"])
        self.run_once(rows)  # the same rows again: nothing new measured, the bad rows are still there
        self.assertEqual(db.run(OPEN), ["1"])
        good = [{"id": i, "name": f"horse {i}"} for i in range(16, 21)]
        self.assertEqual(self.run_once(good), ([], "ok|"))
        self.assertEqual(db.run(OPEN), ["0"])  # the clean run closed quality_failed


if __name__ == "__main__":
    unittest.main()
