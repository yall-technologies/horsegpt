"""When a show is safe to load: rows are add-only, so a show read before it is over would keep half its results.

Sites post in American time and in the evening, so a show counts as over two days after its last day."""

import contextlib
import datetime
import re

SETTLE_DAYS = 2
WAIT = datetime.timedelta(days=SETTLE_DAYS)
DATES = re.compile(r"^([A-Z][a-z]{2}) (\d{1,2})(?:, (\d{4}))?(?:\s*-\s*(?:([A-Z][a-z]{2}) )?(\d{1,2}))?, (\d{4})$")
LATE_DAYS = 30  # how long a show that is over but still lacks results is looked at again
DAY = re.compile(r"\b(\d{1,2})/(\d{1,2})/(\d{4})\b")


def over_on(text):
    """The day a show counts as over, from the last MM/DD/YYYY in the text; None when it names no day."""
    days = [datetime.date(int(y), int(m), int(d)) for m, d, y in DAY.findall(text or "")]
    return max(days) + WAIT if days else None


def is_over(text, today=None):
    """True once the show counts as over, or when the text names no day."""
    over = over_on(text)
    return over is None or over <= (today or datetime.datetime.now(datetime.UTC).date())


def nearest(month, day, near):
    """That month and day in the year closest to the date `near`; None when there is no such day. For titles that
    leave the year out."""
    days = []
    for year in (near.year - 1, near.year, near.year + 1):
        with contextlib.suppress(ValueError):
            days.append(datetime.date(year, month, day))
    return min(days, key=lambda d: abs(d - near), default=None)


def edited_on(modified_gmt):
    """The moment a WordPress feed says a post was last changed."""
    return datetime.datetime.fromisoformat(modified_gmt).replace(tzinfo=datetime.UTC)


def post_wanted(modified_gmt, read_at, now):
    """True for a post to read now: left alone for SETTLE_DAYS (sites put one up early and fill it in after), and new
    or changed since `read_at`, the moment we read it (None: not held)."""
    changed = edited_on(modified_gmt)
    return now - changed >= WAIT and (read_at is None or read_at < changed)


def month(name):
    """'Nov' as 11."""
    return datetime.datetime.strptime(name, "%b").replace(tzinfo=datetime.UTC).month


def dates(words):
    """First and last day of 'Oct 30-Nov 1, 2026'; the last is None for one day, both when it says something else."""
    found = DATES.match(words)
    if not found:
        return None, None
    first_month, day, first_year, last_month, last_day, year = found.groups()
    first = _day(first_month, day, first_year or year)
    if not last_day:
        return first, None
    last = _day(last_month or first_month, last_day, year)
    if first > last:  # 'Dec 30-Jan 1, 2027' starts the year before
        first = first.replace(year=first.year - 1)
    return first, last


def _day(name, day, year):
    return datetime.date(int(year), month(name), int(day))


def wanted(over_on, today, read_on=None, whole=True):
    """True for a show to read now: it is over (`over_on` None: no day known) and we don't hold it as it stood then.
    `read_on` is the day we read it, None when we don't hold it. One that lacked results (`whole` False) is read again
    until LATE_DAYS after it was over, because some go up late."""
    if over_on is None:
        return read_on is None
    if over_on > today:
        return False
    if read_on is None or read_on < over_on:
        return True
    return not whole and today <= over_on + datetime.timedelta(days=LATE_DAYS)
