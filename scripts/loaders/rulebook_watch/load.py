"""Turn a watcher pull file into add-only SQL for rulebook.page_checks.

Usage: python load.py pull.json > load.sql
"""

import json
import sys

COLS = ["url", "checked_at", "http_status", "content_hash", "text_bytes", "excerpt"]
BATCH = 500


def lit(value):
    if value is None:
        return "null"
    if isinstance(value, int):
        return str(value)
    return "'" + str(value).replace("\x00", "").replace("'", "''") + "'"


def main(path):
    with open(path, encoding="utf-8") as fh:
        rows = json.load(fh)["rows"]
    for start in range(0, len(rows), BATCH):
        values = ",\n".join("(" + ", ".join(lit(r.get(c)) for c in COLS) + ")" for r in rows[start : start + BATCH])
        print(f"insert into rulebook.page_checks ({', '.join(COLS)}) values\n{values};")


if __name__ == "__main__":
    main(sys.argv[1])
