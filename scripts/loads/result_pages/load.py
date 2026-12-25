"""Turn saved pages into SQL for raw.result_pages and raw.result_page_rows. A page read again replaces its own rows.

Usage: python load.py ebr|bbr folder > load.sql   (the folder pull.py filled)
"""

import gzip
import json
import sys
from pathlib import Path

import pipeline_path
import read

sqllit = pipeline_path.pipeline_module("sqllit")
HEAD = ["source", "page_id", "url", "title", "sha256", "unread"]
BATCH = 500
REPLACE = "delete from raw.result_pages where source = {source} and page_id = {page_id};"


def insert(table, cols, rows):
    values = ",\n".join("(" + ", ".join(sqllit.lit(r.get(c)) for c in cols) + ")" for r in rows)
    return f"insert into {table} ({', '.join(cols)}) values\n{values};"


def sql(head, rows):
    """The statements that put one page in."""
    key = {"source": head["source"], "page_id": head["page_id"]}
    yield REPLACE.format(**{k: sqllit.lit(v) for k, v in key.items()})
    yield insert("raw.result_pages", HEAD, [{**head, "unread": json.dumps(head["unread"])}])
    for start in range(0, len(rows), BATCH):
        yield insert("raw.result_page_rows", [*key, *read.COLS], [{**key, **r} for r in rows[start : start + BATCH]])


def main(source, folder):
    seen = set()
    pages = dict(entry.split(" ", 1) for entry in (Path(folder) / "pages.txt").read_text().splitlines())
    if left := {p.name for p in Path(folder).glob("*.gz")} - pages.keys():
        sys.exit(f"{len(left)} saved pages are not in pages.txt, so nothing was read. Run pull.py again")
    for name, url in pages.items():
        with gzip.open(Path(folder) / name) as fh:
            got = read.page(source, url, fh.read().decode("utf-8", "replace"))
        if got and got[1] and got[0]["page_id"] not in seen:
            seen.add(got[0]["page_id"])
            print("\n".join(sql(*got)))
    print(len(seen), "pages", file=sys.stderr)


if __name__ == "__main__":
    main(*sys.argv[1:3])
