"""Add-only SQL for PRCA entries (daysheets: draw position, contestant, hometown, performance) and, where the
feed has no results grid, the placings written in its summary. Tables: raw.prca_daysheet_pull,
raw.prca_summary_results_pull. Usage: python daysheet.py RODEO_ID [RODEO_ID ...] > load.sql
"""
import datetime
import html
import re
import sys

import client
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import sqllit

CREATE = """create table if not exists raw.prca_daysheet_pull (
  entry_id bigint primary key, rodeo_id int not null, event_code text, event_name text, go_round int,
  performance text, session_start text, go_position int, contestant_id int, contestant_number int, name text,
  hometown text, team_id int, has_turnout boolean, stock_name text,
  source_url text not null, pulled_at timestamptz not null);
create table if not exists raw.prca_summary_results_pull (
  rodeo_id int not null, event_name text not null, place int not null, name_text text not null, mark numeric,
  money numeric, source_url text not null, pulled_at timestamptz not null,
  primary key (rodeo_id, event_name, name_text));"""
LINE = re.compile(r"(\d+)\. (?:\(tie\) )?(.+?), ([\d.]+)(?: (?:points|seconds))?(?:, \$([\d,]+)(?: each)?)?$")


def lit(v):
    """Shared safe SQL literal (pipeline/sqllit.py)."""
    return sqllit.lit(v, strip=True)


def entries(data):
    for _, labels in sorted((data or {}).items()):
        for _, events in (labels or {}).items():
            for _, obj in (events or {}).items():
                yield from (obj.get("Events") if isinstance(obj, dict) else obj) or []


def summary_lines(text):
    t = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " | ", text)))
    for m in re.finditer(r"\| ([A-Z][A-Za-z\- ]{3,40}): \| \| \| (.+?)(?= \| )", t):
        for part in re.split(r"; (?=\d+\. )", m.group(2)):
            hit = LINE.match(part.strip(" ."))
            if hit:
                place, names, mark, money = hit.groups()
                for name in re.split(r", | and ", names):
                    amount = float(money.replace(",", "")) if money else None
                    yield m.group(1), int(place), name.strip(), float(mark), amount


def main(ids):
    at = datetime.datetime.now(datetime.UTC).isoformat()
    print(CREATE)
    for rid in ids:
        page, url = client.api("daysheet", {"id": rid})
        rows = [[e["EventEntryId"], int(rid), e.get("EventType"), (e.get("EventName") or "").strip(), e.get("GoRound"),
                 e.get("Performance"), e.get("StartDate"), e.get("GoPosition"), e.get("ContestantId"),
                 e.get("ContestantNumber"), e.get("Name"), e.get("Hometown"), e.get("TeamId"), e.get("HasTurnout"),
                 e.get("StockName"), url, at] for e in entries(page.get("data"))]
        if rows:
            values = ",\n".join("(" + ", ".join(lit(v) for v in r) + ")" for r in rows)
            into = sqllit.target("raw.prca_daysheet_pull", CREATE)
            print(f"insert into {into} values\n{values}\non conflict do nothing;")
        res, rurl = client.api("results", {"rodeoid": rid})
        text = ((res.get("data") or [{}])[0] or {}).get("ApResults") or ""
        lines = [[int(rid), ev, place, name, mark, money, rurl, at]
                 for ev, place, name, mark, money in summary_lines(text)]
        if lines:
            print(f"insert into {sqllit.target('raw.prca_summary_results_pull', CREATE)} values\n" + ",\n".join(
                "(" + ", ".join(lit(v) for v in r) + ")" for r in lines) + "\non conflict do nothing;")


if __name__ == "__main__":
    main(sys.argv[1:])
