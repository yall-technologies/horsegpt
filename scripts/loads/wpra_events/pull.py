"""Read WPRA's schedule pages and write every event on them to one JSON file.

Usage: python pull.py out.json from_year to_year
The first run (nothing loaded yet) starts at FIRST_YEAR, the oldest year with events on the site.
"""

import json
import sys
import time

import parse
import pipeline_path
import requests

db = pipeline_path.pipeline_module("db")

PAGE = "https://wpra.com/standings-circuit-auto/?type=all&standingsYear={year}&month={month:02d}"
FIRST_YEAR = 2013
PAUSE_S = 1
TRIES = 3
TIMEOUT_S = 90


def read(url):
    """One page's HTML. Tries again on a slow or failed answer, then gives up loudly."""
    for attempt in range(1, TRIES + 1):
        try:
            got = requests.get(url, timeout=TIMEOUT_S, headers={"User-Agent": "Mozilla/5.0 (compatible)"})
            got.raise_for_status()
            return got.text
        except requests.RequestException:
            if attempt == TRIES:
                raise
            time.sleep(PAUSE_S * attempt)
    return ""


def main(out_path, first, last):
    loaded = db.run("select exists (select 1 from raw.wpra_events);") == ["t"]
    start = int(first) if loaded else FIRST_YEAR
    rows = {}
    for year in range(start, int(last) + 1):
        for month in range(1, 13):
            url = PAGE.format(year=year, month=month)
            found = parse.events(read(url), url)
            rows.update((e["wpra_id"], e) for e in found)
            print(year, month, len(found))
            time.sleep(PAUSE_S)
    with open(out_path, "w", encoding="utf-8") as fh:
        json.dump({"rows": list(rows.values())}, fh)


if __name__ == "__main__":
    main(*sys.argv[1:4])
