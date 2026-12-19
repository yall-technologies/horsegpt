"""Add-only SQL for PRCA rodeos whose feed has only a written results summary (no grid), read round by round.

Each placing becomes one row per contestant: event, round (First round, Finals, Average, Showdown...), place,
name, mark, the money as written and whether it was marked "each". Table: raw.prca_writeup_results.
Usage: python writeup.py RODEO_ID [RODEO_ID ...] > load.sql
"""
import datetime
import html
import re
import sys

import client
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import sqllit

CREATE = """create table if not exists raw.prca_writeup_results (
  rodeo_id int not null, event text not null, round text not null, row_no int not null, place int, name text not null,
  tie boolean, mark text, money numeric, money_each boolean, line_text text, source_url text not null,
  pulled_at timestamptz not null, row_uuid uuid not null default gen_random_uuid(),
  primary key (rodeo_id, event, round, row_no));"""
HEAD = re.compile(r"^(?:(?P<event>[A-Z][A-Za-z' \-/]{2,40}?):\s*)?(?P<round>[A-Z][A-Za-z0-9' \-/]{2,40}?):\s*$")
PLACE = re.compile(r"(?:^|;\s*)(\d+)\.\s+(.+?)(?=;\s*\d+\.\s|$)")
EVENTS = re.compile(r"^(bareback|steer wrestling|team roping|saddle bronc|tie-down|tie down|barrel"
                    r"|bull riding|breakaway|steer roping|all-around|all around|ladies|women|header|heeler)", re.I)
ITEM = re.compile(r"^(?P<tie>\(tie\)\s*)?(?P<names>.+?),\s*(?P<mark>[\d.]+[^,$]*?|NT|NS)\s*,?\s*"
                  r"(?:\$(?P<money>[\d,]+(?:\.\d+)?)(?P<each>\s+each)?)?\.?\s*$")


TABLE_COLS = ("raw.prca_writeup_results (rodeo_id, event, round, row_no, place, name, tie, mark, money, money_each,"
              " line_text, source_url, pulled_at)")


def lit(v):
    """Shared safe SQL literal (pipeline/sqllit.py)."""
    return sqllit.lit(v)


def rows(text):
    lines = [x.strip() for x in html.unescape(re.sub(r"<[^>]+>", "\n", text)).splitlines() if x.strip()]
    title = lines[0] if lines else ""
    default = "Saddle bronc riding" if "bronc" in title.lower() else title  # one-event rodeos have no event heading
    event, rnd, n = None, None, {}
    for line in lines:
        head = HEAD.match(line)
        if head:
            if head["event"]:
                event, rnd = head["event"].strip(), head["round"].strip()
            elif EVENTS.match(head["round"]):
                event, rnd = head["round"].strip(), "Results"
            else:
                event, rnd = event or default, head["round"].strip()
            continue
        if not event or not re.match(r"\d+\.", line):
            continue
        for place, body in PLACE.findall(line):
            item = ITEM.match(body.strip())
            if not item:
                continue
            names = [x.strip() for x in re.split(r",\s*|\s+and\s+", item["names"]) if x.strip()]
            names = [re.sub(r"\s+on\s+.*$", "", x) for x in names]
            money = float(item["money"].replace(",", "")) if item["money"] else None
            for name in names:
                key = (event, rnd)
                n[key] = n.get(key, 0) + 1
                yield (event, rnd or "Results", n[key], int(place), name, bool(item["tie"]) or len(names) > 1,
                       item["mark"].strip(), money, bool(item["each"]), body.strip())


def main(ids):
    at = datetime.datetime.now(datetime.UTC).isoformat()
    print(CREATE)
    for rid in ids:
        res, url = client.api("results", {"rodeoid": rid})
        text = ((res.get("data") or [{}])[0] or {}).get("ApResults") or ""
        got = [[int(rid), *r, url, at] for r in rows(text)]
        print(f"-- {rid}: {len(got)} rows", file=sys.stderr)
        if got:
            values = ",\n".join("(" + ", ".join(lit(v) for v in r) + ")" for r in got)
            print(f"insert into {TABLE_COLS} values\n{values}\non conflict do nothing;")


if __name__ == "__main__":
    main(sys.argv[1:])
