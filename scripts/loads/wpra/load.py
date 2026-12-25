"""Turn a WPRA pull file into add-only SQL for yalls-backend (raw.wpra_results_pull).

Usage: python load.py pull.json > load.sql. Rows already loaded are skipped by row_key.
"""
import hashlib
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import settled
import sqllit

COLS = ["row_key", "results_kind", "standing_year", "month", "rodeo_id", "rodeo", "rodeo_type", "go_name",
        "place", "rider_name", "time_or_score", "money", "line", "source_url", "pulled_at"]
# Kinds not loaded yet. Many jackpots are also held from another site (SGP, SaddleBook), and until the nightly
# results step can tell the two apart, a second copy would count the same run twice.
HELD_BACK = {"jackpot"}
CREATE = """create table if not exists raw.wpra_results_pull (
  row_key text primary key, results_kind text not null, standing_year int not null, month int not null,
  rodeo_id text, rodeo text, rodeo_type text, go_name text, place int, rider_name text, time_or_score text,
  money numeric, line text not null, source_url text not null, pulled_at timestamptz not null);"""


def lit(v):
    """Shared safe SQL literal (pipeline/sqllit.py)."""
    return sqllit.lit(v, keep_empty=True)


def main(path):
    data = json.load(open(path, encoding="utf-8"))
    seen, rows = set(), []
    for r in data["rows"]:
        if r["results_kind"] != "pro_rodeo" or not settled.is_over(r["rodeo"]):
            continue
        if (r["rodeo_type"] or "").strip().lower() in HELD_BACK:
            continue
        raw_key = "|".join([str(r["rodeo_id"]), r["go_name"], r["line"]]).encode()
        key = hashlib.md5(raw_key, usedforsecurity=False).hexdigest()
        if key in seen:
            continue
        seen.add(key)
        rows.append([key] + [r[c] for c in COLS[1:-1]] + [data["pulled_at"]])
    print(CREATE)
    for i in range(0, len(rows), 1000):
        values = ",\n".join("(" + ", ".join(lit(v) for v in row) + ")" for row in rows[i:i + 1000])
        print(f"insert into raw.wpra_results_pull ({', '.join(COLS)}) values\n{values}\n"
              "on conflict (row_key) do nothing;")


if __name__ == "__main__":
    main(sys.argv[1])
