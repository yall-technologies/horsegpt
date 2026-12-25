"""Turn the saved result sheets into SQL for raw.show_sheets and raw.show_sheet_lines. Prints how each sheet was read.

Usage: python load.py folder > load.sql   (fetches a sheet the folder doesn't hold yet; needs pdftotext)
"""

import hashlib
import itertools
import subprocess
import sys
import urllib.request
from pathlib import Path

import sheet_read
import yaml

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "pipeline"))
import sqllit  # noqa: E402

LINE = (
    "class_key class_no class_name entries judge place place_raw draw horse reg_no owner rider score time_sec"
).split()
SHEET = "event_name start_date end_date year venue city state same_as".split()
BATCH = 500


def text(folder, url):
    """The sheet's words, laid out as printed. A sheet is fetched once."""
    pdf = Path(folder) / f"{hashlib.md5(url.encode(), usedforsecurity=False).hexdigest()}.pdf"
    if not pdf.exists():
        ask = urllib.request.Request(url, headers={"User-Agent": "results-reader/1.0"})  # noqa: S310 - https, from sheets.yaml
        with urllib.request.urlopen(ask, timeout=60) as got:  # noqa: S310
            pdf.write_bytes(got.read())
    return subprocess.run(["pdftotext", "-layout", str(pdf), "-"], capture_output=True, text=True, check=True).stdout  # noqa: S603, S607


def insert(table, cols, rows):
    """Insert statements for the rows, a batch at a time."""
    for batch in itertools.batched(rows, BATCH):
        values = ",\n".join("(" + ", ".join(sqllit.lit(v) for v in row) + ")" for row in batch)
        yield f"insert into {table} ({', '.join(cols)}) values\n{values};"


def sheet(said, platform, base):
    """One sheet's own facts, as raw.show_sheets keeps them."""
    start = said.get("start")
    facts = {
        **said,
        "event_name": said["name"],
        "start_date": start and str(start),
        "end_date": said.get("end") and str(said["end"]),
        "year": said.get("year") or (start and start.year),
        "same_as": said.get("same_as") and base + said["same_as"],
    }
    return [base + said["file"], platform, *(facts.get(c) for c in SHEET)]


def lines(rows, url):
    """The placings of a sheet; two partners on one line are part 1 and 2."""
    for number, group in itertools.groupby(rows, key=lambda r: r["line"]):
        for part, row in enumerate(group, 1):
            yield [url, number, part, *(str(row[c]) if c == "class_key" else row.get(c) for c in LINE)]


def main(folder):
    listed = yaml.safe_load((HERE / "sheets.yaml").read_text())
    base = listed["base"]
    print("begin;")
    sheets = [sheet(s, listed["platform"], base) for s in listed["sheets"]]
    print("\n".join(insert("raw.show_sheets", ["source_url", "platform", *SHEET], sheets)))
    for said in listed["sheets"]:
        if said.get("same_as"):
            continue
        url = base + said["file"]
        rows, unread = sheet_read.read(text(folder, url))
        print("\n".join(insert("raw.show_sheet_lines", ["source_url", "line", "part", *LINE], lines(rows, url))))
        print(f"{said['name']}: {len(rows)} placings, {len(unread)} lines not read", file=sys.stderr)
    print("commit;")


if __name__ == "__main__":
    main(sys.argv[1])
