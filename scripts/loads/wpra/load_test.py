#!/usr/bin/env python3
"""Proves jackpots stay out of the load, so a run also held from another site isn't counted twice.
Usage: python3 scripts/loads/wpra/load_test.py"""

import contextlib
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import load


def row(name, rodeo_type):
    return {"results_kind": "pro_rodeo", "standing_year": 2026, "month": 1, "rodeo_id": name, "money": 1,
            "rodeo": "Town, TX 01/01/2026 - 01/02/2026", "rodeo_type": rodeo_type, "go_name": "Round 1", "place": 1,
            "rider_name": name, "time_or_score": "17.000", "line": name, "source_url": "x"}


class HeldBackTest(unittest.TestCase):
    def test_rodeos_load_and_jackpots_do_not(self):
        rows = [row("rodeo-row", "Rodeo"), row("jackpot-row", "Jackpot"), row("spaced-row", " JACKPOT "),
                row("untyped-row", None)]
        with tempfile.NamedTemporaryFile("w", suffix=".json") as f:
            json.dump({"pulled_at": "2026-02-01T00:00:00+00:00", "rows": rows}, f)
            f.flush()
            with contextlib.redirect_stdout(io.StringIO()) as out:
                load.main(f.name)
        self.assertIn("rodeo-row", out.getvalue())
        self.assertIn("untyped-row", out.getvalue())
        self.assertNotIn("jackpot-row", out.getvalue())
        self.assertNotIn("spaced-row", out.getvalue())


if __name__ == "__main__":
    unittest.main()
