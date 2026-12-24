"""Turn a WPRA events pull file into SQL for raw.wpra_events: new events are added, changed ones brought up to date.

Usage: python load.py pull.json > load.sql
"""

import json
import sys

import pipeline_path

sqllit = pipeline_path.pipeline_module("sqllit")

COLS = [
    "wpra_id",
    "name",
    "kind",
    "start_date",
    "end_date",
    "city",
    "state",
    "venue",
    "address",
    "producer",
    "stock_contractor",
    "details",
    "files",
    "source_url",
]
BATCH = 200


def main(path):
    with open(path, encoding="utf-8") as fh:
        rows = json.load(fh)["rows"]
    new = [c for c in COLS if c != "wpra_id"]
    for start in range(0, len(rows), BATCH):
        values = ",\n".join(
            "(" + ", ".join(sqllit.lit(r.get(c)) for c in COLS) + ")" for r in rows[start : start + BATCH]
        )
        print(
            f"insert into raw.wpra_events as e ({', '.join(COLS)}) values\n{values}\n"
            f"on conflict (wpra_id) do update set {', '.join(f'{c} = excluded.{c}' for c in new)}, pulled_at = now();"
        )


if __name__ == "__main__":
    main(sys.argv[1])
