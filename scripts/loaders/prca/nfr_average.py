"""Pull the NFR average (aggregate) lines from the feed's written summary (ApResults) when the results grid has
no average round (GoRound 555) yet, as for the 2026 NFR. Prints add-only SQL for raw.prca_nfr_average_pull.

Contestant ids come from the same rodeo's go-round rows in prca_db.runs (matched on name and event).
Usage: python nfr_average.py RODEO_ID names.tsv > load.sql   (names.tsv: event_code, contestant_id, name)
"""
import datetime
import html
import re
import sys

import client
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import sqllit

HEADS = {"Bareback riding": "BB", "Steer wrestling": "SW", "Team roping": "TR", "Saddle bronc riding": "SB",
         "Tie-down roping": "TD", "Barrel racing": "GB", "Bull riding": "BR", "Breakaway roping": "LB",
         "Steer roping": "SR"}
ENTRY = re.compile(r"(\d+)\. (?:\(tie\) )?(.+?), ([\d.]+)(?: (?:points|seconds))?(?: on (\w+) head)?"
                   r"(?:, \$([\d,]+)(?: each)?)?$")
CREATE = """create table if not exists raw.prca_nfr_average_pull (
  rodeo_id int not null, event_code text not null, place int not null, name_text text not null, contestant_id int,
  mark numeric, head_count text, money numeric, source_id text, source_url text not null,
  pulled_at timestamptz not null,
  primary key (rodeo_id, event_code, name_text));"""


def lit(v):
    """Shared safe SQL literal (pipeline/sqllit.py)."""
    return sqllit.lit(v)


def sections(text):
    """(event_code, average text) for each event in the summary."""
    t = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " | ", text)))
    marks = [(m.start(), m.group(1)) for m in re.finditer(r"\| ([A-Z][A-Za-z\- ]{3,40}): \|", t)]
    event = None
    for i, (pos, head) in enumerate(marks):
        if head in HEADS:
            event = HEADS[head]
        elif head == "Average" and event:
            end = marks[i + 1][0] if i + 1 < len(marks) else len(t)
            yield event, t[pos:end].split(":", 1)[1].strip(" |").split(" | ")[0]


def entries(event, body):
    for part in re.split(r"; (?=\d+\. )", body):
        m = ENTRY.match(part.strip(" .|"))
        if not m:
            print(f"skip {event}: unparsed '{part[:80]}'", file=sys.stderr)
            continue
        place, names, mark, heads, money = m.groups()
        each = [n.strip() for n in re.split(r" and |/", names)] if event == "TR" or " and " in names else [names]
        for name in each:
            yield int(place), name, float(mark), heads, float(money.replace(",", "")) if money else None


def main(rodeo_id, names_path):
    ids = {}
    for line in open(names_path, encoding="utf-8"):
        ev, cid, name = line.rstrip("\n").split("\t")
        ids[(ev, name.lower())] = int(float(cid))
    page, url = client.api("results", {"rodeoid": rodeo_id})
    text = (page.get("data") or [{}])[0].get("ApResults") or ""
    at = datetime.datetime.now(datetime.UTC).isoformat()
    rows = []
    for event, body in sections(text):
        for place, name, mark, heads, money in entries(event, body):
            cid = ids.get((event, name.lower()))
            src = f"prca_api:apresults:{rodeo_id}:{event}:555:{cid or name}"
            rows.append([int(rodeo_id), event, place, name, cid, mark, heads, money, src, url, at])
    print(CREATE)
    values = ",\n".join("(" + ", ".join(lit(v) for v in r) + ")" for r in rows)
    print("insert into raw.prca_nfr_average_pull (rodeo_id, event_code, place, name_text, contestant_id, mark, "
          f"head_count, money, source_id, source_url, pulled_at) values\n{values}\non conflict do nothing;")


if __name__ == "__main__":
    main(*sys.argv[1:])
