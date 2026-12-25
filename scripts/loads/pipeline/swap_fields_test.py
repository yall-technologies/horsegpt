#!/usr/bin/env python3
"""Proves, on a scratch database, that swapped names stop a load at APRA, EWU, France Galop and PRCA too.
Usage: BACKEND_DB_URL=<scratch> python3 scripts/loads/pipeline/swap_fields_test.py (skips without it)"""

import os
import subprocess
import unittest
from pathlib import Path

RULES = Path(__file__).resolve().parents[3] / "web/supabase/yalls-backend/20261225_pipeline_swap_fields.sql"
# slug, table, its other required columns with a value, the rider column and the horse column (None: it has none)
SITES = [
    ("apra_australian_pro_rodeo", "raw.apra_results_rows", "media_id, source_url", "0, 'x'", "competitor", None),
    ("ewu_european_western", "raw.ewu_results_rows", "source_url", "'swap-test'", "rider", "horse"),
    ("france_galop", "raw.france_galop_results", "race_url, source_url", "'swap-test', 'x'", "jockey", "horse"),
    ("prca_prorodeo", "raw.prca_runs_pull", "rodeo_id, source_url", "0, 'x'", "contestant_name", "stock_name"),
]
KNOWN = """insert into barrel_db.riders (rider_key) select 'swap rider ' || chr(96 + n) from generate_series(1, 25) n;
insert into barrel_db.horses (horse_key) select 'swap horse ' || chr(96 + n) from generate_series(1, 25) n;"""


@unittest.skipUnless(os.environ.get("BACKEND_DB_URL"), "needs a scratch database")
class SwapFieldsTest(unittest.TestCase):
    def load(self, site, rider_holds, horse_holds):
        """Load 25 rows, then the swap stop, all undone at the end; returns what psql said went wrong."""
        slug, table, cols, values, rider, horse = site
        names = f", {rider}" + (f", {horse}" if horse else "")
        holds = f", 'Swap {rider_holds} ' || chr(96 + n)" + (f", 'Swap {horse_holds} ' || chr(96 + n)" if horse else "")
        rules = RULES.read_text(encoding="utf-8").replace("begin;\n", "").replace("commit;\n", "")
        fill = " ".join(["insert into", table, f"({cols}, row_no, pulled_at{names})", "select", values,
                         f", 9000 + n, now(){holds} from generate_series(1, 25) n;"])
        stop = f"select pipeline.stop_swapped('{slug}', array['{table}'], now());"
        done = subprocess.run([os.environ.get("PSQL_BIN", "psql"), os.environ["BACKEND_DB_URL"], "-XAtq", "-v",
                               "ON_ERROR_STOP=1"], input="\n".join(["begin;", rules, KNOWN, fill, stop, "rollback;"]),
                              text=True, capture_output=True, check=False)
        return done.stderr

    def test_names_in_their_own_columns_load(self):
        for site in SITES:
            self.assertEqual(self.load(site, "Rider", "Horse"), "", site[0])

    def test_swapped_names_stop_the_load(self):
        for site in SITES:
            self.assertIn("columns look swapped", self.load(site, "Horse", "Rider"), site[0])


if __name__ == "__main__":
    unittest.main()
