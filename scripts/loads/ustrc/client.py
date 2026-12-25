"""Read-only client for United States Team Roping Championships results (ustrc.com).

/results lists the last year's events; the page itself asks /results?handler=ropings for an event's ropings and
?handler=ropingResults for the paid teams of one: place, header, heeler, time, money. robots.txt allows /results.
One request at a time with a 2 second pause.
"""

import html
import re
import sys
import time
from pathlib import Path

import requests

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import settled

URL = "https://www.ustrc.com/results"
PAUSE_SECONDS = 2
EVENT = re.compile(r'<li data-event-id="(\d+)">(.*?)(?=<li data-event-id|</section|$)', re.S)
PRODUCER = re.compile(r'class="author-title">\s*<h2>(.*?)</h2>\s*<span>(.*?)</span>', re.S)
NAME = re.compile(r'class="schedule-info">\s*<h2>(.*?)</h2>', re.S)
PLACE = re.compile(r"<span>Location:</span>(.*?)</li>", re.S)


def text(fragment):
    return " ".join(html.unescape(re.sub(r"<[^>]+>", " ", fragment)).split())


def get(**params):
    time.sleep(PAUSE_SECONDS)
    got = requests.get(URL, params=params, timeout=60, headers={"User-Agent": "Mozilla/5.0"})
    if got.status_code in (403, 429):
        raise RuntimeError(f"BLOCKED: {got.status_code} {got.url}")
    got.raise_for_status()
    return got


def events():
    return read_events(get().text)


def read_events(page):
    """Every event on the results page: number, name, producer, place and days."""
    found = []
    for number, block in EVENT.findall(page):
        producer, days = (text(x) for x in PRODUCER.search(block).groups())
        first, last = settled.dates(days)
        place = PLACE.search(block)
        found.append({"event_id": int(number), "event_name": text(NAME.search(block)[1]), "producer": producer,
                      "place": text(place[1]) if place else None, "dates": days, "start_date": first,
                      "end_date": last or first})
    return found


def ropings(event_id):
    """The event's ropings, each with its paid teams."""
    return [{"roping_id": roping["roping_UID"], "roping_name": roping["ropingName"], "payout": roping["totalPayout"],
             "teams": get(handler="ropingResults", ropingUID=roping["roping_UID"]).json()}
            for roping in get(handler="ropings", eventUID=event_id).json()]
