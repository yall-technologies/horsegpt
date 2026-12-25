"""Read-only client for Better Barrel Races' results (betterbarrelraces.com, Drupal, server-rendered).

A list page names every approved show between two days, a show's page links its finished classes, and a class page has
one row per placing: rider, hometown, BBR number, time, points and money. It names no horse. robots.txt allows all
three. One request at a time with a 2 second pause.
"""

import datetime
import html
import re
import time

import requests

BASE = "https://betterbarrelraces.com/shows"
PAUSE_SECONDS = 2
# The site's own column titles. A title not listed here stops that class.
COLUMNS = {
    "Contestant": "rider_name", "Hometown": "rider_hometown", "BBR No.": "rider_member_id", "Time": "time_raw",
    "Points": "points", "Amt Won": "pay",
}
FIELDS = ["division", *COLUMNS.values()]
SHOW = re.compile(r'<tr><td>([^<]*)</td><td><a href="[^"]*/shows/details/(\d+)">([^<]*)</a></td><td>([^<]*)</td>')
CLASS = re.compile(r'<a href="[^"]*/shows/results/(\d+)">([^<]*)</a>')
TABLE = re.compile(r"<h3>BBR Show Results</h3>.*?<table>(.*?)</table>", re.S)
HEAD = re.compile(r"<th[^>]*>(.*?)</th>", re.S)
ROW = re.compile(r"<tr[^>]*>(.*?)</tr>", re.S)
CELL = re.compile(r"<td[^>]*>(.*?)</td>", re.S)
DIVISION = re.compile(r'class="division-header">(.*?)</td>', re.S)
DAYS = re.compile(r"^([A-Z][a-z]{2}) (\d{1,2})(?:, (\d{4}))?(?:\s*-\s*(?:([A-Z][a-z]{2}) )?(\d{1,2}))?, (\d{4})$")


def text(fragment):
    return " ".join(html.unescape(re.sub(r"<[^>]+>", " ", fragment)).split())


def get(path):
    time.sleep(PAUSE_SECONDS)
    got = requests.get(f"{BASE}/{path}", timeout=120, headers={"User-Agent": "Mozilla/5.0"})
    if got.status_code in (403, 429):
        raise RuntimeError(f"BLOCKED: {got.status_code} {got.url}")
    got.raise_for_status()
    return got.text


def dates(words):
    """First and last day of 'Oct 30-Nov 1, 2026'; the last is None for one day, both when it says something else."""
    found = DAYS.match(words)
    if not found:
        return None, None
    month, day, first_year, last_month, last_day, year = found.groups()
    first = as_day(month, day, first_year or year)
    if not last_day:
        return first, None
    last = as_day(last_month or month, last_day, year)
    if first > last:  # 'Dec 30-Jan 1, 2027' starts the year before
        first = first.replace(year=first.year - 1)
    return first, last


def as_day(month, day, year):
    return datetime.datetime.strptime(f"{month} {day} {year}", "%b %d %Y").replace(tzinfo=datetime.UTC).date()


def list_shows(first, last):
    """Every approved show between two days (YYYY-MM-DD), in date order."""
    shows = []
    for when, show_id, name, where in SHOW.findall(get(f"list/all/all/0/{first}/{last}/0")):
        start, end = dates(text(when))
        shows.append({"show_id": int(show_id), "name": text(name), "place": text(where), "dates": text(when),
                      "start_date": start, "end_date": end})
    return shows


def list_classes(show_id):
    """(class page number, class name) of each class with results; one without them has no link yet."""
    return [(int(number), text(name)) for number, name in CLASS.findall(get(f"details/{show_id}"))]


def class_rows(class_id):
    return rows(get(f"results/{class_id}"))


def rows(page):
    """The placings on a class page, each with the division it stands under."""
    table = TABLE.search(page)
    if not table:
        raise ValueError("no results table")
    heads = [text(head) for head in HEAD.findall(table[1])]
    if unknown := [head for head in heads if head not in COLUMNS]:
        raise ValueError(f"unknown columns {unknown}")
    division, found = None, []
    for row in ROW.findall(table[1]):
        if header := DIVISION.search(row):
            division = text(header[1]).removesuffix("Results").strip()
        elif cells := [text(cell) for cell in CELL.findall(row)]:
            if len(cells) != len(heads):
                raise ValueError(f"a row of {len(cells)} cells under {len(heads)} titles")
            found.append({"division": division, **{COLUMNS[h]: c or None for h, c in zip(heads, cells, strict=True)}})
    return found
