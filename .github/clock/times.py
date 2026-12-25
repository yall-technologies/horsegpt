"""When each timed job starts, and how long it may go without a good run before the owner is told."""

import datetime
from typing import NamedTuple


class Job(NamedTuple):
    schedule: str  # in UTC, as minute hour day month weekday (0 is Sunday)
    quiet: datetime.timedelta  # longest time without a good run


def hours(number):
    return datetime.timedelta(hours=number)


TIMES = {
    "data-pulls.yml": Job("17 * * * *", hours(3)),  # results sites that are due
    "db-backup.yml": Job("0 6 * * *", hours(30)),  # the Mac Studio backup, then the copy in Drive
    "three-way-match.yml": Job("17 13 * * *", hours(30)),  # main, live and the database list
    "answer-test.yml": Job("0 14 * * 1", hours(8 * 24)),  # the 100 questions
}
CLOCK_QUIET = hours(3)  # the clock itself: longer than this means it had stopped
