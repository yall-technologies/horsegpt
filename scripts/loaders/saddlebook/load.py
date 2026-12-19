"""Turn a SaddleBook pull (saddlebook_pull.json from collect.js) into add-only SQL for yalls-backend.

Tables: raw.saddlebook_full_events (one row per event, with page text and producer/sanction links) and
raw.saddlebook_full_runs (one row per scoreboard line). Usage: python load.py saddlebook_pull.json > load.sql
"""
import json
import sys

CREATE = """create table if not exists raw.saddlebook_full_events (
  event_id text primary key, name text, title text, page_text text, links jsonb, course_count int,
  source_url text not null, pulled_at timestamptz not null);
create table if not exists raw.saddlebook_full_runs (
  event_id text not null, course_id text not null, row_no int not null, course_heading text, section text,
  rank text, run_time text, draw text, rider_name text, horse_name text, money text, points text, cells jsonb,
  source_url text not null, pulled_at timestamptz not null, primary key (event_id, course_id, row_no));"""


def lit(v):
    if v is None or v == "":
        return "null"
    if isinstance(v, (list, dict)):
        return "'" + json.dumps(v).replace("'", "''") + "'::jsonb"
    if isinstance(v, int):
        return str(v)
    return "'" + str(v).replace("'", "''") + "'"


def batches(table, cols, rows, key):
    for i in range(0, len(rows), 1000):
        values = ",\n".join("(" + ", ".join(lit(v) for v in r) + ")" for r in rows[i:i + 1000])
        print(f"insert into {table} ({', '.join(cols)}) values\n{values}\non conflict ({key}) do nothing;")


def main(path):
    data = json.load(open(path, encoding="utf-8"))
    events, runs = [], []
    latest = {e["event_id"]: e for e in data["events"]}  # a re-read event replaces an earlier partial read
    for e in latest.values():
        events.append([e["event_id"], e["name"], e["title"], e["page_text"], e["links"], len(e["courses"]),
                       e["source_url"], e["pulled_at"]])
        for c in e["courses"]:
            for n, r in enumerate(c["rows"], start=1):
                runs.append([e["event_id"], c["course_id"], n, c.get("heading"), r["section"], r["rank"], r["time"],
                             r["draw"], r["rider"], r["horse"], r["money"], r["points"], r["cells"],
                             r["page_url"], e["pulled_at"]])
    for err in data.get("errors", []):
        print(err, file=sys.stderr)
    print(CREATE)
    batches("raw.saddlebook_full_events", ["event_id", "name", "title", "page_text", "links", "course_count",
                                           "source_url", "pulled_at"], events, "event_id")
    batches("raw.saddlebook_full_runs", ["event_id", "course_id", "row_no", "course_heading", "section", "rank",
                                         "run_time", "draw", "rider_name", "horse_name", "money", "points", "cells",
                                         "source_url", "pulled_at"], runs, "event_id, course_id, row_no")


if __name__ == "__main__":
    main(sys.argv[1])
