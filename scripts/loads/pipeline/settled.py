"""When a show is safe to load: rows are add-only, so a show read before it is over would keep half its results.

Sites post in American time and in the evening, so a show counts as over two days after its last day."""

import contextlib
import datetime
import re

SETTLE_DAYS = 2
WAIT = datetime.timedelta(days=SETTLE_DAYS)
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


def still_edited(modified_gmt, now):
    """True while a post was changed less than SETTLE_DAYS ago: sites put a post up early and fill it in after."""
    changed = datetime.datetime.fromisoformat(modified_gmt).replace(tzinfo=datetime.UTC)
    return now - changed < WAIT


def wanted(over_on, read_on, today):
    """True for a show that is over (`over_on` None: no day known) and not held as it stood once it was over;
    `read_on` is the day we read it, None when we don't hold it."""
    if over_on is None:
        return read_on is None
    return over_on <= today and (read_on is None or read_on < over_on)


def month(name):
    """'Nov' as 11."""
    return datetime.datetime.strptime(name, "%b").replace(tzinfo=datetime.UTC).month
