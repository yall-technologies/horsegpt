"""Turn a PBR pull (pull.py JSON lines) into add-only SQL for yalls-backend.

Tables: raw.pbr_events (one row per event: season, tour, place, dates) and raw.pbr_result_rows (every row of every
results table - leaderboard and rounds - with rider, bull, scores, contractor, earnings, plus the full row as JSON).
Usage: python load.py pull.jsonl > load.sql. An event already held complete is left whole; one read before it was
over is replaced with the finished one.
"""
import collections
import datetime
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import money
import sqllit
import whole

CREATE = """create table if not exists raw.pbr_events (
  ems_id int primary key, season text, tour text, tour_name text, label text, heads jsonb, table_count int,
  row_count int, source_url text not null, pulled_at timestamptz not null,
  row_uuid uuid not null default gen_random_uuid());
create table if not exists raw.pbr_result_rows (
  ems_id int not null, tab text not null, row_no int not null, place text, rider text, bull text, score text,
  bull_score text, contractor text, agg_score text, earnings numeric, row_data jsonb, source_url text not null,
  pulled_at timestamptz not null, row_uuid uuid not null default gen_random_uuid(),
  primary key (ems_id, tab, row_no));"""


EVENT_COLS = ["ems_id", "season", "tour", "tour_name", "label", "heads", "table_count", "row_count", "source_url",
              "pulled_at"]
ROW_COLS = ["ems_id", "tab", "row_no", "place", "rider", "bull", "score", "bull_score", "contractor", "agg_score",
            "earnings", "row_data", "source_url", "pulled_at"]
CELLS = ["Place", "Rider", "Bull", "Score", "BullScore", "Contractor", "Agg Score"]


def add_event(event, over_on):
    """One row for the event; one read before the event was over, or without results, takes the new values."""
    fresh = ", ".join(f"{c} = excluded.{c}" for c in EVENT_COLS[1:])
    early = f"raw.pbr_events.pulled_at < {sqllit.lit(over_on.isoformat())} or " if over_on else ""
    print(f"insert into raw.pbr_events ({', '.join(EVENT_COLS)}) values\n({', '.join(sqllit.lit(v) for v in event)})\n"
          f"on conflict (ems_id) do update set {fresh} where {early}raw.pbr_events.row_count < excluded.row_count;")


def result_rows(event):
    """Every table's rows, numbered on when two tables share a tab."""
    count = collections.Counter()
    for table in event["tables"]:
        tab = table["tab"] or "table"
        for row in table["rows"]:
            count[tab] += 1
            yield [event["ems_id"], tab, count[tab], *(row.get(cell) for cell in CELLS),
                   money.amount(row.get("Earnings")), row, event["source_url"], event["pulled_at"]]


def main(path):
    print(CREATE)
    with open(path, encoding="utf-8") as fh:
        for event in map(json.loads, fh):
            over_on = event["over_on"] and datetime.date.fromisoformat(event["over_on"])
            rows = list(result_rows(event))
            about = event | {"table_count": len(event["tables"]), "row_count": len(rows)}
            add_event([about[c] for c in EVENT_COLS], over_on)
            print(*whole.insert_sql("raw.pbr_result_rows", ROW_COLS, rows, ["ems_id", "tab"], over_on), sep="\n")


if __name__ == "__main__":
    main(sys.argv[1])
