"""Add-only SQL for Canadian Finals Rodeo results PDFs linked from CPRA results posts.

Each event PDF has a summary table: back number, contestant, hometown, round marks, aggregate, season money,
CFR round money, aggregate money and total (season + CFR, the final standings). Table: raw.cpra_cfr_summary.
Usage: python cfr.py pdf_folder POST_ID [POST_ID ...] > load.sql
"""
import datetime
import os
import re
import subprocess
import sys

import client
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import sqllit

LINE = re.compile(r"^\s*(?P<back>\d+)-(?P<who>.+?)\s{2,}(?P<marks>.*?)\s+(?P<agg>[\d.]+ on \d+ \(\w+\))?\s*"
                  r"\$(?P<season>[\d,.]+)\s+\$(?P<round>[\d,.]+)\s+\$(?P<aggm>[\d,.]+)\s+\$(?P<total>[\d,.]+)\s*$")
CREATE = """create table if not exists raw.cpra_cfr_summary (
  post_id int not null, pdf text not null, row_no int not null, event text, back_no text, contestant text,
  hometown text, marks text, aggregate text, season_money numeric, round_money numeric, agg_money numeric,
  total_money numeric, source_url text not null, pulled_at timestamptz not null,
  row_uuid uuid not null default gen_random_uuid(), primary key (pdf, row_no));"""


TABLE_COLS = ("raw.cpra_cfr_summary (post_id, pdf, row_no, event, back_no, contestant, hometown, marks, aggregate,"
              " season_money, round_money, agg_money, total_money, source_url, pulled_at)")


def lit(v):
    """Shared safe SQL literal (pipeline/sqllit.py)."""
    return sqllit.lit(v)


def money(v):
    return float(v.replace(",", ""))


def main(folder, *post_ids):
    at = datetime.datetime.now(datetime.UTC).isoformat()
    print(CREATE)
    for pid in post_ids:
        post = client._get(f"posts/{pid}", {"_fields": "content"}).json()
        for url in sorted(set(re.findall(r'href="([^"]+\.pdf)"', post["content"]["rendered"]))):
            path = os.path.join(folder, url.rsplit("/", 1)[1])
            if not os.path.exists(path):
                open(path, "wb").write(client._get_url(url).content)
            text = subprocess.run(["pdftotext", "-layout", path, "-"], capture_output=True, text=True).stdout
            event = next((ln.strip() for ln in text.splitlines() if ln.strip()), None)
            rows = []
            for line in text.splitlines():
                m = LINE.match(line)
                if m:
                    who, _, home = m["who"].partition("-")
                    rows.append([int(pid), url.rsplit("/", 1)[1], len(rows) + 1, event, m["back"], who.strip(),
                                 home.strip(), m["marks"].strip(), m["agg"], money(m["season"]), money(m["round"]),
                                 money(m["aggm"]), money(m["total"]), url, at])
            print(f"-- {url}: {len(rows)} rows", file=sys.stderr)
            if rows:
                values = ",\n".join("(" + ", ".join(lit(v) for v in r) + ")" for r in rows)
                print(f"insert into {TABLE_COLS} values\n{values}\non conflict do nothing;")


if __name__ == "__main__":
    main(*sys.argv[1:])
