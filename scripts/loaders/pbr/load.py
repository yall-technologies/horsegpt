"""Turn a PBR pull (pull.py JSON lines) into add-only SQL for yalls-backend.

Tables: raw.pbr_events (one row per event: season, tour, place, dates) and raw.pbr_result_rows (every row of every
results table - leaderboard and rounds - with rider, bull, scores, contractor, earnings, plus the full row as JSON).
Usage: python load.py pull.jsonl > load.sql. Re-runs skip loaded rows.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import sqllit

CREATE = """create table if not exists raw.pbr_events (
  ems_id int primary key, season text, tour text, tour_name text, label text, heads jsonb, table_count int,
  row_count int, source_url text not null, pulled_at timestamptz not null,
  row_uuid uuid not null default gen_random_uuid());
create table if not exists raw.pbr_result_rows (
  ems_id int not null, tab text not null, row_no int not null, place text, rider text, bull text, score text,
  bull_score text, contractor text, agg_score text, earnings numeric, row_data jsonb, source_url text not null,
  pulled_at timestamptz not null, row_uuid uuid not null default gen_random_uuid(),
  primary key (ems_id, tab, row_no));"""


def lit(v):
    """Shared safe SQL literal (pipeline/sqllit.py)."""
    return sqllit.lit(v)


def batches(table, rows):
    for i in range(0, len(rows), 1000):
        values = ",\n".join("(" + ", ".join(lit(v) for v in r) + ")" for r in rows[i:i + 1000])
        print(f"insert into {table} values\n{values}\non conflict do nothing;")


def money(v):
    v = (v or "").replace("$", "").replace(",", "").strip()
    return float(v) if v.replace(".", "", 1).isdigit() else None


def main(path):
    events, rows = [], []
    for line in open(path, encoding="utf-8"):
        e = json.loads(line)
        n = 0
        for t in e["tables"]:
            for i, r in enumerate(t["rows"], start=1):
                n += 1
                rows.append([e["ems_id"], t["tab"] or "table", i, r.get("Place"), r.get("Rider"), r.get("Bull"),
                             r.get("Score"), r.get("BullScore"), r.get("Contractor"), r.get("Agg Score"),
                             money(r.get("Earnings")), r, e["source_url"], e["pulled_at"]])
        events.append([e["ems_id"], e["season"], e["tour"], e["tour_name"], e["label"], e["heads"], len(e["tables"]),
                       n, e["source_url"], e["pulled_at"]])
    print(CREATE)
    batches(sqllit.target("raw.pbr_events", CREATE), events)
    batches(sqllit.target("raw.pbr_result_rows", CREATE), rows)


if __name__ == "__main__":
    main(sys.argv[1])
