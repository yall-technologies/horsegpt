"""Turn an EWU pull (pull.py JSON lines) into add-only SQL for yalls-backend.

Tables: raw.ewu_results_files (one row per results PDF, with its full text) and raw.ewu_results_rows (show, class,
judge, place, rider and rider no, level, region, nation, horse and horse no, sex, breed, age, points, score).
Usage: python load.py pull.jsonl > load.sql. Re-runs skip loaded rows.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import sqllit
import whole

CREATE = """create table if not exists raw.ewu_results_files (
  source_url text primary key, year text, file text, page_text text, row_count int, pulled_at timestamptz not null,
  row_uuid uuid not null default gen_random_uuid());
create table if not exists raw.ewu_results_rows (
  source_url text not null, row_no int not null, show text, class text, judge text, place int, start_no text,
  rider text, rider_no text, level text, region text, nation text, horse text, horse_no text, sex text, breed text,
  age int, points numeric, score numeric, pulled_at timestamptz not null,
  row_uuid uuid not null default gen_random_uuid(), primary key (source_url, row_no));"""
FIELDS = ["show", "class", "judge", "place", "start_no", "rider", "rider_no", "level", "region", "nation", "horse",
          "horse_no", "sex", "breed", "age", "points", "score"]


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
        files.append([f["source_url"], f["year"], f["file"], f["text"], len(f["rows"]), f["pulled_at"]])
        rows += [[f["source_url"], n, *(r[k] for k in FIELDS), f["pulled_at"]] for n, r in enumerate(f["rows"], 1)]
    print(CREATE)
    batches("raw.ewu_results_files", "source_url, year, file, page_text, row_count, pulled_at", files)
    cols = ["source_url", "row_no", *FIELDS, "pulled_at"]
    print(*whole.insert_sql("raw.ewu_results_rows", cols, rows, ["source_url"]), sep="\n")


if __name__ == "__main__":
    main(sys.argv[1])
