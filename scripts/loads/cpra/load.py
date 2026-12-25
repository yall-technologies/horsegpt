"""Turn a CPRA pull (pull.py JSON lines) into add-only SQL for yalls-backend.

Tables: raw.cpra_results_posts (one row per results post, with its full text) and raw.cpra_results_rows (one row
per result line). Usage: python load.py pull.jsonl > load.sql. A post changed since we read it
takes the new values and rows.
"""
import html
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import money
import settled
import whole

CREATE = """create table if not exists raw.cpra_results_posts (
  post_id int primary key, posted_at timestamptz, title text, page_text text, row_count int,
  source_url text not null, pulled_at timestamptz not null);
create table if not exists raw.cpra_results_rows (
  post_id int not null, row_no int not null, event text, round_name text, place text, contestant text, stock text,
  mark text, money numeric, source_url text not null, pulled_at timestamptz not null, primary key (post_id, row_no));"""


def text(fragment):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", fragment))).strip()


POST_COLS = ["post_id", "posted_at", "title", "page_text", "row_count", "source_url", "pulled_at"]
ROW_COLS = ["post_id", "row_no", "event", "round_name", "place", "contestant", "stock", "mark", "money", "source_url",
            "pulled_at"]


def main(path):
    print(CREATE)
    with open(path, encoding="utf-8") as fh:
        for post in map(json.loads, fh):
            url, at = post["link"], post["pulled_at"]
            about = [post["id"], post["date"], text(post["title"]["rendered"]), text(post["content"]["rendered"]),
                     len(post["rows"]), url, at]
            changed = settled.edited_on(post["modified_gmt"])
            print(whole.row_sql("raw.cpra_results_posts", POST_COLS, about, "post_id", changed))
            rows = [[post["id"], n, r["event"], r["round"], r["place"], r["contestant"], r["stock"], r["mark"],
                     money.amount(r["money"]), url, at] for n, r in enumerate(post["rows"], start=1)]
            print(*whole.insert_sql("raw.cpra_results_rows", ROW_COLS, rows, ["post_id"], changed), sep="\n")


if __name__ == "__main__":
    main(sys.argv[1])
