"""Read-only client for BarrelEntryPro's public event and live-results pages.

The site is a Next.js app with no JSON API: each page's server payload (RSC, asked for with
the "RSC: 1" header) carries the classes, entries and runs as JSON. Found by capturing the
site's own requests on Dec 19 2026. One request at a time with a pause between them.
"""
import json
import re
import time

import requests

BASE = "https://barrelentrypro.com"
PAUSE_SECONDS = 1.5
HEADERS = {"RSC": "1", "User-Agent": "Mozilla/5.0 (compatible; horse-results-reader)"}
EVENT_ID = re.compile(r"/events/([0-9a-f-]{36})")
_decoder = json.JSONDecoder()


def _get(path):
    time.sleep(PAUSE_SECONDS)
    resp = requests.get(BASE + path, headers=HEADERS, timeout=30)
    resp.raise_for_status()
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
    for entry in entries:
        entry["profiles"] = _resolve(payload, entry.get("profiles"))
        entry["horses"] = _resolve(payload, entry.get("horses"))
    return {
        "event_id": event_id,
        "event": meta.groupdict() if meta else {},
        "classes": _json_after(payload, "initialClasses") or [],
        "entries": entries,
        "runs": _json_after(payload, "initialRuns") or [],
        "source_url": f"{BASE}/live?id={event_id}",
    }
