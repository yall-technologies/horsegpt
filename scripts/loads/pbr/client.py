"""Read-only client for PBR (Professional Bull Riders) results on pbr.com, every tour worldwide.

The results page loads three HTML fragments: resultTourDropdown (tours for a season - Unleash The Beast, Team
Series, Velocity, Touring Pro, Challenger, PBR Australia, Canada, Brazil...), resultEventList (events, data-id)
and ResultsAsync?emsId= (event tables: leaderboard and each round, with rider, bull, scores, contractor, money).
pbr.com has no robots.txt. One request at a time with a 1.5 second pause.
"""
import datetime
import html
import re
import sys
import time
from pathlib import Path

import requests

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import settled

SITE = "https://www.pbr.com"
SURFACE = SITE + "/Umbraco/surface/ResultsSurface/"
PAUSE_SECONDS = 1.5
LAST_OWN_MONTH = 8  # August: from September on, a season may be the next year's
LABEL = re.compile(r"^([A-Z][a-z]{2}) (\d{1,2})(?:-(\d{1,2}))? ")  # 'Dec 19-20 PBR CHICAGO', 'Oct 30-01 Campo Grande'


def get(url, params=None):
    time.sleep(PAUSE_SECONDS)
    resp = requests.get(url, params=params, timeout=60, headers={"User-Agent": "Mozilla/5.0"})
    if resp.status_code in (403, 429):
        raise RuntimeError(f"BLOCKED: {resp.status_code} {resp.url}")
    resp.raise_for_status()
    return resp.text, resp.url


def text(fragment):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", fragment))).strip()


def seasons():
    page, _ = get(SITE + "/results/")
    box = page[page.find('id="resultSeason"'):]
    return re.findall(r'<option value="([^"]+)"', box[: box.find("</select>")])


def tours(season):
    page, _ = get(SURFACE + "resultTourDropdown", {"umbId": "1189", "seasonSelected": season, "tourSelected": ""})
    return re.findall(r'<option value="([^"]+)"[^>]*>([^<]*)', page)


def events(season, tour):
    page, _ = get(SURFACE + "resultEventList", {"seasonSelected": season, "tourSelected": tour})
    out = []
    for block in re.split(r'(?=data-id=")', page)[1:]:
        ems = re.match(r'data-id="(\d+)"', block).group(1)
        out.append({"ems_id": int(ems), "label": text(block.split(">", 1)[1]).split("<")[0].strip()[:200]})
    return out


def results(ems_id):
    """Header (tour, place, dates) and every table: its tab name and rows as header -> cell."""
    page, url = get(SURFACE + "ResultsAsync", {"emsId": ems_id})
    heads = [text(h) for h in re.findall(r"<h[2-5][^>]*>(.*?)</h[2-5]>", page, re.S)[:4]]
    tables = []
    for m in re.finditer(r"<table.*?</table>", page, re.S):
        panes = re.findall(r'id="([a-zA-Z0-9-]+)-tab-pane"', page[: m.start()])
        cols = [text(c) for c in re.findall(r"<th[^>]*>(.*?)</th>", m.group(0), re.S)]
        rows = []
        for tr in re.findall(r"<tr[^>]*>(.*?)</tr>", m.group(0), re.S):
            cells = [text(c) for c in re.findall(r"<td[^>]*>(.*?)</td>", tr, re.S)]
            if cells:
                rows.append(dict(zip(cols, cells, strict=True)) if len(cells) == len(cols) else {"cells": cells})
        tables.append({"tab": panes[-1] if panes else None, "rows": rows})
    return {"heads": heads, "tables": tables, "source_url": url}


def over_on(label, season, today):
    """The day an event counts as over, from its label; None when the label names no day. The label leaves the year
    out: January to August fall in the season's own year ('2026', 'TC26'), and since a season can start in the autumn
    before it or end in the autumn of it, later months take the year closest to today."""
    found = LABEL.match(label)
    if not found:
        return None
    month, first, last = settled.month(found[1]), int(found[2]), int(found[3] or found[2])
    if last < first:  # it runs into the next month
        month = month % 12 + 1
    if month <= LAST_OWN_MONTH:
        day = datetime.date(2000 + int(season[-2:]), month, last)
    else:
        day = settled.nearest(month, last, today)
    return day and day + settled.WAIT
