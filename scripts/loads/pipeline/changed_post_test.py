#!/usr/bin/env python3
"""Proves, on a scratch database, that a post the site corrects after we read it takes the new rows, for both sites
that publish results as posts.
Usage: BACKEND_DB_URL=<scratch> python3 scripts/loads/pipeline/changed_post_test.py (skips without it)"""

import contextlib
import importlib.util
import io
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

LOADS = Path(__file__).resolve().parent.parent
FIRST = ("2026-12-01T00:00:00", "2026-12-04T00:00:00+00:00")  # last changed, read
FIXED = ("2026-12-09T00:00:00", "2026-12-12T00:00:00+00:00")
SITES = {
    "ebarrelracing": ("drop table if exists raw.ebr_posts_pull, raw.ebr_runs_pull;", """select 'answer=',
        (select row_count from raw.ebr_posts_pull), string_agg(rider_name, ',' order by row_no), sum(pay)::int
        from raw.ebr_runs_pull;"""),
    "cpra": ("drop table if exists raw.cpra_results_posts, raw.cpra_results_rows;", """select 'answer=',
        (select row_count from raw.cpra_results_posts), string_agg(contestant, ',' order by row_no), sum(money)::int
        from raw.cpra_results_rows;"""),
}


def record(site, times, runs):
    """What pull.py writes for one post holding these (rider, pay) runs."""
    changed, pulled = times
    if site == "cpra":
        rows = [{**dict.fromkeys(("event", "round", "place", "stock", "mark")), "contestant": who, "money": pay}
                for who, pay in runs]
        return {"id": 1, "date": changed, "modified_gmt": changed, "title": {"rendered": "t"}, "link": "u",
                "content": {"rendered": ""}, "rows": rows, "pulled_at": pulled}
    return {"post_id": 1, "title": "t", "posted_at": changed, "changed_at": changed + "Z", "event_date": None,
            "event_end_date": None, "source_url": "u", "pulled_at": pulled,
            "rows": [{"rider_name": who, "pay": pay} for who, pay in runs]}


def module(site):
    for name in ("client", "load"):  # each site has its own
        sys.modules.pop(name, None)
    sys.path.insert(0, str(LOADS / site))
    try:
        spec = importlib.util.spec_from_file_location("load", LOADS / site / "load.py")
        found = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(found)
    finally:
        sys.path.remove(str(LOADS / site))
    return found


def held_after(site, *records):
    """'row_count|riders|money' held after loading these records one by one, in a transaction that is always undone."""
    load, script = module(site), "begin; create schema if not exists raw;"
    empty, question = SITES[site]
    script += empty
    for one in records:
        with tempfile.NamedTemporaryFile("w", suffix=".jsonl") as f, contextlib.redirect_stdout(io.StringIO()) as out:
            f.write(json.dumps(one))
            f.flush()
            load.main(f.name)
        script += out.getvalue()
    script += f"{question} rollback;"
    done = subprocess.run([os.environ.get("PSQL_BIN", "psql"), os.environ["BACKEND_DB_URL"], "-XAtq", "-v",
                           "ON_ERROR_STOP=1"], input=script, text=True, capture_output=True, check=True)
    return done.stdout.strip().removeprefix("answer=|")


@unittest.skipUnless(os.environ.get("BACKEND_DB_URL"), "needs a scratch database")
class ChangedPostTest(unittest.TestCase):
    def test_a_corrected_post_replaces_what_we_hold(self):
        old = [("Ann", "10"), ("Bo", "5")]
        for site in SITES:
            first = record(site, FIRST, old)
            grown = record(site, FIXED, [("Ann", "20"), ("Bo", "5"), ("Cy", "1")])
            shrunk = record(site, FIXED, [("Bo", "7")])
            with self.subTest(site):
                self.assertEqual(held_after(site, first, grown, grown), "3|Ann,Bo,Cy|26")
                self.assertEqual(held_after(site, first, shrunk), "1|Bo|7")

    def test_an_unchanged_post_read_again_adds_nothing(self):
        for site in SITES:
            first = record(site, FIRST, [("Ann", "10")])
            again = {**record(site, FIRST, [("Bo", "5"), ("Ann", "10")]), "pulled_at": FIXED[1]}
            with self.subTest(site):
                self.assertEqual(held_after(site, first, again), "1|Ann|10")


if __name__ == "__main__":
    unittest.main()
