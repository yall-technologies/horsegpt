"""When a show is safe to load: rows are add-only, so a show read before it is over would keep half its results.

Sites post in American time and in the evening, so a show counts as over two days after its last day."""

import datetime
import re

SETTLE_DAYS = 2
DAY = re.compile(r"\b(\d{1,2})/(\d{1,2})/(\d{4})\b")


def over_on(text):
    """The day a show counts as over, from the last MM/DD/YYYY in the text; None when it names no day."""
    days = [datetime.date(int(y), int(m), int(d)) for m, d, y in DAY.findall(text or "")]
    return max(days) + datetime.timedelta(days=SETTLE_DAYS) if days else None


def is_over(text, today=None):
    """True once the show counts as over, or when the text names no day."""
    over = over_on(text)
    return over is None or over <= (today or datetime.datetime.now(datetime.UTC).date())
