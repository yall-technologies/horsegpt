"""Read-only client for Stockyard Events' results (stockyardevents.com, server-rendered).

/events?when=past lists the finished shows and /events/<name>?tab=results holds every class and side pot of one, by
division: place, 'rider / horse', time, money. robots.txt allows all. One request at a time with a 2 second pause.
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

BASE = "https://stockyardevents.com/events"
PAUSE_SECONDS = 2
LINK = re.compile(re.escape(BASE) + r'/([^"?/]+)["?]')
DAYS = re.compile(r"\b([A-Z][a-z]{2}) (\d{1,2})(?:\s*[-–]\s*(?:([A-Z][a-z]{2}) )?(\d{1,2}))?(?:, (\d{4}))?\s*(?=·)")
TITLE = re.compile(r"<h1[^>]*>(.*?)</h1>(.*?)<(?:h2|nav|label)", re.S)
BLOCK = re.compile(r'data-res="([^"]+)"(.*?)(?=data-res="|$)', re.S)
HEADING = re.compile(r"<h2[^>]*>(.*?)</h2>", re.S)
DIVISION = re.compile(r"<h3[^>]*>(.*?)</h3>(.*?)(?=<h3|$)", re.S)
ROW = re.compile(r"<tr[^>]*>(.*?)</tr>", re.S)
CELL = re.compile(r"<td[^>]*>(.*?)</td>", re.S)


def text(fragment):
    return " ".join(html.unescape(re.sub(r"<[^>]+>", " ", fragment)).split())


def get(path):
    time.sleep(PAUSE_SECONDS)
    got = requests.get(BASE + path, timeout=120, headers={"User-Agent": "Mozilla/5.0"})
    if got.status_code in (403, 429):
        raise RuntimeError(f"BLOCKED: {got.status_code} {got.url}")
    got.raise_for_status()
    return got.text


def past_shows():
    """The names of the finished shows, as they stand in the pages' addresses."""
    return list(dict.fromkeys(LINK.findall(get("?when=past"))))


def show(slug, today):
    return read(get(f"/{slug}?tab=results"), today)


def read(page, today):
    """One show's name, days, place and its placings; no placings while its producer hasn't posted any."""
    title = TITLE.search(page)
    if not title:
        raise ValueError("no show title")
    first, last = dates(text(page[: title.start()])[-80:], today)
    place, _, venue = text(title[2]).partition(" · ")
    return {"event_name": text(title[1]), "start_date": first, "end_date": last, "place": place,
            "venue": venue.split(" Entries ")[0].strip() or None, "rows": list(placings(page))}


def dates(words, today):
    """First and last day from 'Nov 20-21, 2026 ·'; the year closest to today when it is left out."""
    found = DAYS.search(words)
    if not found:
        return None, None
    month, first, last_month, last, year = found.groups()
    pairs = ((month, first), (last_month or month, last or first))
    if year:
        return tuple(datetime.date(int(year), settled.month(m), int(d)) for m, d in pairs)
    return tuple(settled.nearest(settled.month(m), int(d), today) for m, d in pairs)


def placings(page):
    for _, block in BLOCK.findall(page):
        heading = HEADING.search(block)
        for division, table in DIVISION.findall(block):
            for row in ROW.findall(table):
                cells = [text(cell) for cell in CELL.findall(row)]
                if cells[0] == "SCR":  # scratched: no time and no money
                    cells = [*cells[:2], None, None]
                if len(cells) != 4:
                    raise ValueError(f"a row that isn't place, rider / horse, time, money: {cells}")
                rider, _, horse = cells[1].partition(" / ")
                yield {"class_name": text(heading[1]) if heading else None, "division": text(division),
                       "place": cells[0], "rider_name": rider, "horse_name": horse or None, "time_raw": cells[2],
                       "pay": cells[3]}
