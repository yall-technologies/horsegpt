"""Turn saved PRCA rodeo pages into SQL for raw.prca_rodeos_pull. A rodeo read again brings its own row up to date.

Usage: python load.py folder > load.sql   (the folder result_pages/pull.py filled)
"""

import gzip
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "pipeline"))
import sqllit  # noqa: E402

# our column: the feed's name for it. People in the feed (winners, birth dates) are not read.
COLS = {
    "rodeo_id": "RodeoId",
    "rodeo_number": "RodeoNumber",
    "season_year": "SeasonYear",
    "name": "Name",
    "city": "City",
    "state": "StateAbbrv",
    "venue": "VenueName",
    "start_date": "StartDate",
    "end_date": "EndDate",
    "payout": "Payout",
    "circuit_id": "CircuitId",
    "website": "WebsiteUrl",
    "in_progress": "InProgress",
}
DATES = ("start_date", "end_date")
NO_DATE = "0001-"
BATCH = 500


def day(said):
    """A date as printed, or None for the feed's way of saying it has none (the year 1)."""
    return None if not said or said.startswith(NO_DATE) else said[:10]


def row(text, url):
    """One rodeo as our columns, or None when the feed has no such rodeo."""
    said = json.loads(text).get("data") or {}
    got = {ours: said.get(theirs) for ours, theirs in COLS.items()}
    if not got["rodeo_id"] or not (got["name"] or "").strip():
        return None
    if not url.endswith(f"={got['rodeo_id']}"):
        raise ValueError(f"asked for {url}, got rodeo {got['rodeo_id']}")
    got = {k: (v.strip() or None) if isinstance(v, str) else v for k, v in got.items()}
    got["rodeo_number"] = str(got["rodeo_number"]) if got["rodeo_number"] is not None else None
    return {**got, **{k: day(got[k]) for k in DATES}, "source_url": url}


def sql(rows):
    cols = [*COLS, "source_url"]
    new = ", ".join(f"{c} = excluded.{c}" for c in cols[1:])
    for start in range(0, len(rows), BATCH):
        values = ",\n".join(
            "(" + ", ".join(sqllit.lit(r[c]) for c in cols) + ", now())" for r in rows[start : start + BATCH]
        )
        yield (
            f"insert into raw.prca_rodeos_pull ({', '.join(cols)}, pulled_at) values\n{values}\n"
            f"on conflict (rodeo_id) do update set {new}, pulled_at = excluded.pulled_at;"
        )


def main(folder):
    folder, rows = Path(folder), []
    pages = (folder / "pages.txt").read_text().splitlines()
    for name, url in (p.split(" ", 1) for p in pages):
        with gzip.open(folder / name, "rt", encoding="utf-8") as fh:
            rows.append(row(fh.read(), url))
    found = [r for r in rows if r]
    print("\n".join(sql(found)))
    print(f"{len(found)} rodeos, {len(rows) - len(found)} numbers with no rodeo", file=sys.stderr)


if __name__ == "__main__":
    main(sys.argv[1])
