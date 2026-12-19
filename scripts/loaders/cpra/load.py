"""Turn a CPRA pull (pull.py JSON) into add-only SQL for yalls-backend.

Tables: raw.cpra_results_posts (one row per results post, with its full text) and raw.cpra_results_rows (one row
per result line). Usage: python load.py pull.json > load.sql. Re-runs skip loaded rows.
"""
import html
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import sqllit

CREATE = """create table if not exists raw.cpra_results_posts (
  post_id int primary key, posted_at timestamptz, title text, page_text text, row_count int,
  source_url text not null, pulled_at timestamptz not null);
create table if not exists raw.cpra_results_rows (
  post_id int not null, row_no int not null, event text, round_name text, place text, contestant text, stock text,
  mark text, money numeric, source_url text not null, pulled_at timestamptz not null, primary key (post_id, row_no));"""


def lit(v):
    """Shared safe SQL literal (pipeline/sqllit.py)."""
    return sqllit.lit(v)


def text(fragment):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", fragment))).strip()


def batches(table, rows):
    for i in range(0, len(rows), 1000):
        values = ",\n".join("(" + ", ".join(lit(v) for v in r) + ")" for r in rows[i:i + 1000])
        print(f"insert into {table} values\n{values}\non conflict do nothing;")


def money(v):
    return float(v) if v and re.fullmatch(r"\d+(\.\d+)?", v) else None


def main(path):
    data = json.load(open(path, encoding="utf-8"))
    at, posts, rows = data["pulled_at"], [], []
    for p in data["posts"]:
        posts.append([p["id"], p["date"], text(p["title"]["rendered"]), text(p["content"]["rendered"]),
                      len(p["rows"]), p["link"], at])
        for n, r in enumerate(p["rows"], start=1):
            rows.append([p["id"], n, r["event"], r["round"], r["place"], r["contestant"], r["stock"], r["mark"],
                         money(r["money"]), p["link"], at])
    print(CREATE)
    batches(sqllit.target("raw.cpra_results_posts", CREATE), posts)
    batches(sqllit.target("raw.cpra_results_rows", CREATE), rows)


if __name__ == "__main__":
    main(sys.argv[1])
