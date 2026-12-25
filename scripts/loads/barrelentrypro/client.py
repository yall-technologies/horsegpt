"""Read-only client for BarrelEntryPro's public event and live-results pages.

The site is a Next.js app with no JSON API: each page's server payload (RSC, asked for with
the "RSC: 1" header) carries the classes, entries and runs as JSON. Found by capturing the
site's own requests on Dec 19 2026. One request at a time with a pause between them.
"""
import datetime
import json
import re
import sys
import time
from pathlib import Path

import requests

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import settled

BASE = "https://barrelentrypro.com"
PAUSE_SECONDS = 1.5
HEADERS = {"RSC": "1", "User-Agent": "Mozilla/5.0 (compatible; horse-results-reader)"}
EVENT_ID = re.compile(r"/events/([0-9a-f-]{36})")
_decoder = json.JSONDecoder()


def _get(path):
    time.sleep(PAUSE_SECONDS)
    resp = requests.get(BASE + path, headers=HEADERS, timeout=30)
    resp.raise_for_status()
    resp.encoding = "utf-8"  # the payload is UTF-8 but the header names no charset
    return resp.text


def _json_after(payload, key):
    """Decode the JSON value that follows "key": in an RSC payload, or None."""
    at = payload.find(f'"{key}":')
    if at < 0:
        return None
    value, _ = _decoder.raw_decode(payload, at + len(key) + 3)
    return value


def _resolve(payload, value):
    """Swap RSC row references such as "$e" for the rows they point to."""
    if isinstance(value, str) and re.fullmatch(r"\$[0-9a-f]+", value):
        row = re.search(r"(?m)^" + value[1:] + r":", payload)
        return _decoder.raw_decode(payload, row.end())[0] if row else None
    return value


def list_event_ids():
    """Every event id linked from the public events list and the live-results picker."""
    ids = set(EVENT_ID.findall(_get("/events")))
    live = _get("/live")
    ids.update(e["id"] for e in (_json_after(live, "events") or []) if "id" in e)
    ids.update(re.findall(r'"id":"([0-9a-f-]{36})","name":"[^"]*","venue_name"', live))
    return sorted(ids)


def get_event(event_id):
    """One event's details, classes, entries and runs from its live-results page."""
    payload = _get(f"/live?id={event_id}")
    if _json_after(payload, "selectedId") != event_id:
        return None
    meta = re.search(
        r'\{"id":"' + event_id + r'","name":"(?P<name>[^"]*)","venue_name":"(?P<venue>[^"]*)",'
        r'"city":"(?P<city>[^"]*)","state":"(?P<state>[^"]*)","event_date":"(?P<date>[^"]*)",'
        r'"status":"(?P<status>[^"]*)"', payload)
    entries = _json_after(payload, "initialEntries") or []
    event = meta.groupdict() if meta else {}
    if entries and not event:  # an older show the live page no longer lists by name
        event = event_from_page(_get(f"/events/{event_id}"))
    for entry in entries:
        entry["profiles"] = _resolve(payload, entry.get("profiles"))
        entry["horses"] = _resolve(payload, entry.get("horses"))
    return {
        "event_id": event_id,
        "event": event,
        "classes": _json_after(payload, "initialClasses") or [],
        "entries": entries,
        "runs": _json_after(payload, "initialRuns") or [],
        "source_url": f"{BASE}/live?id={event_id}",
    }


def event_from_page(payload, today=None):
    """A show's name, place and day from its own page; complete once that day is over. Empty when one is missing."""
    name = re.search(r'\["\$","h1",null,\{[^{}]*"children":"([^"]+)"', payload)
    place = re.search(r'"children":\["([^"]+)",\["\$","br",null,\{\}\],"[^"]*","([^"]+)",", ","([A-Z]{2})"\]', payload)
    day = re.search(r'"(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day, ([A-Z][a-z]+ \d{1,2}, \d{4})"', payload)
    if not (name and place and day):
        return {}
    date = datetime.datetime.strptime(day[1], "%B %d, %Y").date()
    today = today or datetime.datetime.now(datetime.UTC).date()
    return {"name": name[1], "venue": place[1], "city": place[2].strip(), "state": place[3], "date": date.isoformat(),
            "status": "complete" if date <= today - datetime.timedelta(days=settled.SETTLE_DAYS) else "open"}


def get_event_details(event_id):
    """Venue, street address, date, times, flyer and write-up from the public event page.

    The page does not name a producer or a producer website; those appear only inside the write-up, if at all.
    """
    payload = _get(f"/events/{event_id}")
    spans = re.findall(r'\["\$","span",null,\{"children":(\[[^\]]*?\]|"[^"]*")\}\]', payload)
    texts = [s.strip('"') if s.startswith('"') else " ".join(re.findall(r'"([^"$][^"]*)"', s))
             for s in spans]
    place = re.search(r'"children":\["([^"]+)",\["\$","br",null,\{\}\],"([^"]*)"', payload)
    about = re.search(r'About this event"\}\],\["\$","[a-z]+",null,\{[^{}]*"children":"((?:[^"\\]|\\.)*)"', payload)
    flyer = re.search(r'"src":"([^"]*event-flyers[^"]*)"', payload)
    return {
        "event_id": event_id,
        "venue": place.group(1) if place else None,
        "street_address": place.group(2).strip(" ,") if place else None,
        "date_text": next((t for t in texts if re.search(r"\b20\d\d\b", t)), None),
        "gates_open": next((t for t in texts if t.startswith("Gates open")), None),
        "start_time": next((t for t in texts if t.startswith("Start time")), None),
        "about": json.loads(f'"{about.group(1)}"') if about else None,
        "flyer_url": flyer.group(1) if flyer else None,
        "source_url": f"{BASE}/events/{event_id}",
    }
