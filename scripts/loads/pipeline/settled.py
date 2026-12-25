"""When a show is safe to load: rows are add-only, so a show read before it is over would keep half its results.

Sites post in American time and in the evening, so a show counts as over two days after its last day."""

import datetime
import re

SETTLE_DAYS = 2
LATE_DAYS = 30  # how long a show that is over but still lacks results is looked at again
DAY = re.compile(r"\b(\d{1,2})/(\d{1,2})/(\d{4})\b")


def over_on(text):
    """The day a show counts as over, from the last MM/DD/YYYY in the text; None when it names no day."""
    days = [datetime.date(int(y), int(m), int(d)) for m, d, y in DAY.findall(text or "")]
    return max(days) + datetime.timedelta(days=SETTLE_DAYS) if days else None


def is_over(text, today=None):
    """True once the show counts as over, or when the text names no day."""
    over = over_on(text)
    return over is None or over <= (today or datetime.datetime.now(datetime.UTC).date())


def wanted(over_on, read_on, today, whole=True):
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
