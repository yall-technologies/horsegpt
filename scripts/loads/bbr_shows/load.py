"""Turn saved show pages into SQL for raw.bbr_shows: new shows are added, changed ones brought up to date.

Usage: python load.py folder > load.sql   (the folder result_pages/pull.py filled)
"""

import gzip
import sys
from pathlib import Path

import parse
import pipeline_path

sqllit = pipeline_path.pipeline_module("sqllit")
BATCH = 200


def rows(folder):
    """Every show in the folder, once."""
    pages = dict(entry.split(" ", 1) for entry in (Path(folder) / "pages.txt").read_text().splitlines())
    for name, url in pages.items():
        with gzip.open(Path(folder) / name) as fh:
            got = parse.show(fh.read().decode("utf-8", "replace"), url)
        if got:
            yield got


def insert(batch):
    cols = list(batch[0])
    values = ",\n".join("(" + ", ".join(sqllit.lit(r[c]) for c in cols) + ")" for r in batch)
    new = [c for c in cols if c != "event_id"]
    return (
        f"insert into raw.bbr_shows as s ({', '.join(cols)}) values\n{values}\n"
        f"on conflict (event_id) do update set {', '.join(f'{c} = excluded.{c}' for c in new)}, pulled_at = now();"
    )


def main(folder):
    found = list(rows(folder))
    for start in range(0, len(found), BATCH):
        print(insert(found[start : start + BATCH]))
    print(len(found), "shows", file=sys.stderr)


if __name__ == "__main__":
    main(sys.argv[1])
