"""Pull PRCA contestant records from the feed's athlete endpoint: every result (rodeo, event, round, place, mark,
payoff, season), the averages, and official earnings per season. Used to find rodeos missing from our results.
Usage: python athlete.py out.jsonl YEAR   (contestants = everyone in that year's world standings, every event)
       python athlete.py load out.jsonl > load.sql
"""

import datetime
import json
import os
import sys
import zlib

import client
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import sqllit

EVENTS = ["BB", "SW", "TR", "TRHL", "SB", "TD", "GB", "BR", "SR", "LB"]
CREATE = """create table if not exists raw.prca_athlete_results (
  contestant_id int not null, rodeo_result_id bigint not null, kind text not null, rodeo_id int, rodeo_name text,
  city text, state text, start_date date, event_code text, round text, place numeric, score numeric,
  time numeric, payoff numeric, stock text, season_year int, source_url text not null,
  pulled_at timestamptz not null, row_uuid uuid not null default gen_random_uuid(),
  primary key (contestant_id, kind, rodeo_result_id));
create table if not exists raw.prca_athlete_earnings (
  contestant_id int not null, season_year int not null, event_code text not null, earnings numeric,
  name text, source_url text not null, pulled_at timestamptz not null,
  row_uuid uuid not null default gen_random_uuid(), primary key (contestant_id, season_year, event_code));"""


def pull(out_path, year):
    done = set()
    if os.path.exists(out_path):
        done = {json.loads(line)["ContestantId"] for line in open(out_path, encoding="utf-8")}
    ids = set()
    for ev in EVENTS:
        try:
            rows = client.api("standings", {"year": year, "type": "world", "event": ev})[0].get("data") or []
        except Exception as err:  # noqa: BLE001
            print(f"skip standings {ev}: {err}")
            continue
        ids |= {r["ContestantId"] for r in rows if r.get("ContestantId")}
    with open(out_path, "a", encoding="utf-8") as out:
        for cid in sorted(ids - done):
            try:
                data, url = client.api("athlete", {"id": cid})
            except Exception as err:  # noqa: BLE001
                print(f"skip athlete {cid}: {err}")
                if "BLOCKED" in str(err):
                    raise
                continue
            rec = data.get("data") or {}
            rec.pop("BiographyText", None)
            rec.update(source_url=url, pulled_at=datetime.datetime.now(datetime.UTC).isoformat())
            out.write(json.dumps(rec) + "\n")
    print("contestants", len(ids))


def lit(v):
    """Shared safe SQL literal (pipeline/sqllit.py)."""
    return sqllit.lit(v)


RESULTS_COLS = ("raw.prca_athlete_results (contestant_id, rodeo_result_id, kind, rodeo_id, rodeo_name, city, state,"
                " start_date, event_code, round, place, score, time, payoff, stock, season_year, source_url,"
                " pulled_at)")
EARNINGS_COLS = ("raw.prca_athlete_earnings (contestant_id, season_year, event_code, earnings, name, source_url,"
                 " pulled_at)")


def result_id(r):
    """The feed's result id (RodeoResultId, or AggregateId for averages). A row with neither gets a stable negative
    id from its own content, so distinct rows never collide on the key and none is dropped."""
    for key in ("RodeoResultId", "AggregateId"):
        if r.get(key) is not None:
            return r[key]
    return -zlib.crc32(json.dumps(r, sort_keys=True).encode())


def load(path):
    res, earn = [], []
    for line in open(path, encoding="utf-8"):
        a = json.loads(line)
        cid, url, at = a["ContestantId"], a["source_url"], a["pulled_at"]
        for kind in ("Results", "Averages"):
            for r in a.get(kind) or []:
                res.append(
                    [
                        cid,
                        result_id(r),
                        kind.lower(),
                        r.get("RodeoId"),
                        r.get("RodeoName"),
                        r.get("City"),
                        r.get("StateAbbrv"),
                        (r.get("StartDate") or "")[:10] or None,
                        r.get("EventType"),
                        r.get("Round"),
                        r.get("Place"),
                        r.get("Score"),
                        r.get("Time"),
                        r.get("Payoff"),
                        r.get("Stock"),
                        r.get("SeasonYear"),
                        url,
                        at,
                    ]
                )
        for season in (a.get("Earnings") or {}).values():
            for e in season:
                earn.append(
                    [
                        cid,
                        e["SeasonYear"],
                        e["EventType"],
                        e["Earnings"],
                        f"{a.get('FirstName', '')} {a.get('LastName', '')}".strip(),
                        url,
                        at,
                    ]
                )
    print(CREATE)
    for table, rows in ((RESULTS_COLS, res), (EARNINGS_COLS, earn)):
        for i in range(0, len(rows), 1000):
            values = ",\n".join("(" + ", ".join(lit(v) for v in r) + ")" for r in rows[i : i + 1000])
            print(f"insert into {table} values\n{values}\non conflict do nothing;")


if __name__ == "__main__":
    if sys.argv[1] == "load":
        load(sys.argv[2])
    else:
        pull(sys.argv[1], sys.argv[2])
