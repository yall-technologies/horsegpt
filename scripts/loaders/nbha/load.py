"""Turn an NBHA show-index pull file into add-only SQL for yalls-backend (raw.nbha_show_index).

Usage: python load.py pull.json > load.sql. Shows already loaded are skipped by show_name.
"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import sqllit

COLS = ["show_name", "show_year", "dates", "place", "total_payout", "results_url", "source_url", "pulled_at"]


def lit(value):
    """Shared safe SQL literal (pipeline/sqllit.py)."""
    return sqllit.lit(value, keep_empty=True)


def main(path):
    with open(path, encoding="utf-8") as fh:
        data = json.load(fh)
    rows = [
        [
            s["name"].strip(),
            int(s["year"]),
            s["dates"].strip(),
            s["place"].strip(),
            s["payout"],
            s["link"],
            s["source_url"],
            data["pulled_at"],
        ]
        for s in data["shows"]
    ]
    if not rows:
        return
    values = ",\n".join("(" + ", ".join(lit(v) for v in row) + ")" for row in rows)
    print(f"insert into raw.nbha_show_index ({', '.join(COLS)}) values\n{values}\non conflict (show_name) do nothing;")


if __name__ == "__main__":
    main(sys.argv[1])
