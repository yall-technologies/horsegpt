"""Turn an APRA pull (pull.py JSON lines) into add-only SQL for yalls-backend.

Tables: raw.apra_results_files (one row per results PDF, with its full text) and raw.apra_results_rows (event,
round, place, competitor, livestock/standings code, score or time, prize money, bonus).
Usage: python load.py pull.jsonl > load.sql. Re-runs skip loaded rows.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import sqllit
import whole

CREATE = """create table if not exists raw.apra_results_files (
  media_id int primary key, posted_at timestamptz, title text, rodeo text, date_from text, date_to text,
  page_text text, row_count int, source_url text not null, pulled_at timestamptz not null,
  row_uuid uuid not null default gen_random_uuid());
create table if not exists raw.apra_results_rows (
  media_id int not null, row_no int not null, event text, round int, place int, competitor text, code text,
  mark text, money numeric, bonus numeric, source_url text not null, pulled_at timestamptz not null,
  row_uuid uuid not null default gen_random_uuid(), primary key (media_id, row_no));"""


def lit(v):
    """Shared safe SQL literal (pipeline/sqllit.py)."""
    return sqllit.lit(v)


def batches(table, cols, rows):
    for i in range(0, len(rows), 1000):
        values = ",\n".join("(" + ", ".join(lit(v) for v in r) + ")" for r in rows[i : i + 1000])
        print(f"insert into {table} ({cols}) values\n{values}\non conflict do nothing;")


def main(path):
    files, rows = [], []
    for line in open(path, encoding="utf-8"):
        f = json.loads(line)
        files.append([f["media_id"], f["posted_at"], f["title"], f["rodeo"], f["date_from"], f["date_to"], f["text"],
                      len(f["rows"]), f["source_url"], f["pulled_at"]])
        for n, r in enumerate(f["rows"], start=1):
            rows.append([f["media_id"], n, r["event"], r["round"], r["place"], r["name"], r["code"], r["mark"],
                         r["money"], r["bonus"], f["source_url"], f["pulled_at"]])
    print(CREATE)
    batches("raw.apra_results_files", "media_id, posted_at, title, rodeo, date_from, date_to, page_text, row_count, "
            "source_url, pulled_at", files)
    cols = ["media_id", "row_no", "event", "round", "place", "competitor", "code", "mark", "money", "bonus",
            "source_url", "pulled_at"]
    print(*whole.insert_sql("raw.apra_results_rows", cols, rows, ["media_id"]), sep="\n")


if __name__ == "__main__":
    main(sys.argv[1])
