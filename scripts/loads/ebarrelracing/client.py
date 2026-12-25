"""Read-only client for eBarrelRacing's results posts (ebarrelracing.com, WordPress).

Each show is one post; its public feed (wp-json/wp/v2/posts) carries the finished table: class, division, place,
rider, horse, time, pay, draw. robots.txt allows it. One request at a time with a 2 second pause.
"""

import contextlib
import datetime
import html
import re
import time

import requests

FEED = "https://ebarrelracing.com/barrel-racing-results/wp-json/wp/v2/posts"
PAUSE_SECONDS = 2
PER_PAGE = 20
# The site's own column titles, as they vary from show to show. A title not listed here stops that show.
COLUMNS = {
    "CLASS": "class_name", "EVENT": "class_name", "D": "division", "PL": "place", "RIDER": "rider_name",
    "NAME": "rider_name", "HORSE": "horse_name", "TIME": "time_raw", "PAY": "pay", "MONEY": "pay", "DRW": "draw",
    "DRAW": "draw", "DRAW#": "draw", "DRAW #": "draw", "DATE": "run_day", "DAY": "run_day", "ID": None,
}
FIELDS = [*dict.fromkeys(name for name in COLUMNS.values() if name)]
TABLE = re.compile(r"<table[\s\S]*?</table>")
ROW = re.compile(r"<tr[^>]*>([\s\S]*?)</tr>")
CELL = re.compile(r"<t[hd][^>]*>([\s\S]*?)</t[hd]>")
MONTHS = {name: n for n, name in enumerate(
    ("jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"), start=1)}
DATE = re.compile(r"\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? (\d{1,2})(?:st|nd|rd|th)?\b"
                  r"(?:\s*(?:-|–|&|to)\s*(?:([a-z]{3})[a-z]*\.? )?(\d{1,2})(?!\d)(?:st|nd|rd|th)?)?", re.IGNORECASE)
NUMBERS = re.compile(r"\b(\d{1,2})[-/](\d{1,2})[-/]\d{2,4}\b")


def text(fragment):
    return html.unescape(re.sub(r"<[^>]+>|\s+", " ", fragment)).replace("\xa0", " ").strip()


def posts(since):
    """Every results post put up on or after `since` (YYYY-MM-DD), newest first, with its page content."""
    page, last = 1, 1
    while page <= last:
        time.sleep(PAUSE_SECONDS)
        got = requests.get(FEED, params={"after": f"{since}T00:00:00", "per_page": PER_PAGE, "page": page,
                                         "_fields": "id,date,modified_gmt,link,title,content"},
                           timeout=120, headers={"User-Agent": "Mozilla/5.0"})
        if got.status_code in (403, 429):
            raise RuntimeError(f"BLOCKED: {got.status_code} {got.url}")
        got.raise_for_status()
        last = int(got.headers.get("X-WP-TotalPages", 1))
        yield from got.json()
        page += 1


def runs(content):
    """The rows of a post's results tables; the money-total row has no names and is left out."""
    found = []
    for table in TABLE.findall(content):
        rows = [[text(c) for c in CELL.findall(row)] for row in ROW.findall(table)]
        heads = [cell.upper() for cell in rows[0]] if rows else []
        unknown = [head for head in heads if head not in COLUMNS]
        if unknown:
            raise ValueError(f"columns we don't know: {', '.join(unknown)}")
        for row in rows[1:]:
            run = {COLUMNS[head]: cell or None for head, cell in zip(heads, row, strict=False) if COLUMNS[head]}
            named = run.get("rider_name") or run.get("horse_name")
            if named and [cell.upper() for cell in row] != heads:
                found.append(run)
    return found


def dates(title, posted):
    """First and last day of the show from its title ('Nov 28 - 29, 2026'); the last is None for one day. The year is
    the one that puts the show nearest its post: titles leave the year out, and some still say last year's."""
    posted = datetime.date.fromisoformat(posted[:10])
    plain, named = NUMBERS.search(title), DATE.search(title)
    if plain:
        return nearest(int(plain[1]), int(plain[2]), posted), None
    if not named:
        return None, None
    first = nearest(MONTHS[named[1].lower()], int(named[2]), posted)
    end_month = MONTHS.get((named[3] or named[1]).lower())
    end = nearest(end_month, int(named[4]), posted) if named[4] and end_month else None
    return first, end if first and end and end > first else None


def nearest(month, day, posted):
    """That month and day in the year closest to the posting date; None when there is no such day."""
    days = []
    for year in (posted.year - 1, posted.year, posted.year + 1):
        with contextlib.suppress(ValueError):
            days.append(datetime.date(year, month, day))
    return min(days, key=lambda d: abs(d - posted), default=None)
