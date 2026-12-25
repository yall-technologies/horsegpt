"""Turn a Better Barrel Races pull (pull.py JSON lines) into add-only SQL for yalls-backend.

Tables: raw.bbr_classes_pull (one row per class, with its show) and raw.bbr_runs_pull (its placings). class_id and
show_id are the numbers in our older rows' source_class_id (bbr-<show_id>-<class_id>). The site marks a run without a
time as 99.999; it is kept as shown. Usage: python load.py pull.jsonl
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import client
import money
import sqllit
import whole

CREATE = """create table if not exists raw.bbr_classes_pull (
  class_id bigint primary key, class_name text, show_id bigint not null, show_name text, place text, dates text,
  start_date date, end_date date, row_count int, source_url text not null, pulled_at timestamptz not null,
  row_uuid uuid not null default gen_random_uuid());
create table if not exists raw.bbr_runs_pull (
  class_id bigint not null, row_no int not null, division text, rider_name text, rider_hometown text,
  rider_member_id text, time_raw text, points numeric, pay numeric, horse_name text, horse_points numeric,
  source_url text not null,
  pulled_at timestamptz not null, row_uuid uuid not null default gen_random_uuid(), primary key (class_id, row_no));"""
CLASS_COLS = ["class_id", "class_name", "show_id", "show_name", "place", "dates", "start_date", "end_date",
              "row_count", "source_url", "pulled_at"]
RUN_COLS = ["class_id", "row_no", *client.FIELDS, "source_url", "pulled_at"]
AMOUNTS = ("points", "pay", "horse_points")


def main(path):
    print(CREATE)
    with open(path, encoding="utf-8") as fh:
        for cls in map(json.loads, fh):
            show, url, at = cls["show"], f"{client.BASE}/results/{cls['class_id']}", cls["pulled_at"]
            about = [cls["class_id"], cls["class_name"], show["show_id"], show["name"], show["place"], show["dates"],
                     show["start_date"], show["end_date"], len(cls["rows"]), url, at]
            print(f"insert into raw.bbr_classes_pull ({', '.join(CLASS_COLS)}) values\n"
                  f"({', '.join(sqllit.lit(v) for v in about)})\non conflict do nothing;")
            rows = [[cls["class_id"], n, *(money.number(r.get(f)) if f in AMOUNTS else r.get(f) for f in client.FIELDS),
                     url, at] for n, r in enumerate(cls["rows"], start=1)]
            print(*whole.insert_sql("raw.bbr_runs_pull", RUN_COLS, rows, ["class_id"]), sep="\n")


if __name__ == "__main__":
    main(sys.argv[1])
