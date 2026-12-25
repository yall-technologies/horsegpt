"""Turn an eBarrelRacing pull (pull.py JSON lines) into add-only SQL for yalls-backend.

Tables: raw.ebr_posts_pull (one row per show) and raw.ebr_runs_pull (class, division, place, rider, horse, time, pay,
draw). post_id is the number in our older rows' source_event_id (ebr-<post_id>). Usage: python load.py pull.jsonl
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import client
import sqllit
import whole

CREATE = """create table if not exists raw.ebr_posts_pull (
  post_id bigint primary key, event_name text, event_date date, event_end_date date, posted_at timestamp,
  changed_at timestamptz, row_count int, source_url text not null, pulled_at timestamptz not null,
  row_uuid uuid not null default gen_random_uuid());
create table if not exists raw.ebr_runs_pull (
  post_id bigint not null, row_no int not null, class_name text, division text, place text, rider_name text,
  horse_name text, time_raw text, pay numeric, draw text, run_day text, source_url text not null,
  pulled_at timestamptz not null, row_uuid uuid not null default gen_random_uuid(), primary key (post_id, row_no));"""
POST_COLS = ["post_id", "event_name", "event_date", "event_end_date", "posted_at", "changed_at", "row_count",
             "source_url", "pulled_at"]


def money(shown):
    """'$1,250.50' as 1250.5; None when the cell is empty or isn't an amount."""
    digits = (shown or "").replace("$", "").replace(",", "").strip()
    return float(digits) if digits.replace(".", "", 1).isdigit() else None


def main(path):
    print(CREATE)
    with open(path, encoding="utf-8") as fh:
        shows = [json.loads(line) for line in fh]
    for show in shows:
        url, at = show["source_url"], show["pulled_at"]
        post = [show["post_id"], show["title"], show["event_date"], show["event_end_date"], show["posted_at"],
                show["changed_at"], len(show["rows"]), url, at]
        print(f"insert into raw.ebr_posts_pull ({', '.join(POST_COLS)}) values\n"
              f"({', '.join(sqllit.lit(v) for v in post)})\non conflict do nothing;")
        rows = [[show["post_id"], n, *(money(r.get(f)) if f == "pay" else r.get(f) for f in client.FIELDS), url, at]
                for n, r in enumerate(show["rows"], start=1)]
        cols = ["post_id", "row_no", *client.FIELDS, "source_url", "pulled_at"]
        print(*whole.insert_sql("raw.ebr_runs_pull", cols, rows, ["post_id"]), sep="\n")


if __name__ == "__main__":
    main(sys.argv[1])
