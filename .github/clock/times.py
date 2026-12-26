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
    "data-pulls-own.yml": Job("40 20 * * *", hours(8 * 24)),  # sites that refuse cloud computers; they are due weekly
    "db-backup.yml": Job("0 6 * * *", hours(30)),  # the nightly backup, saved in the private bucket and opened again
    "db-backup-drive.yml": Job("30 7 * * *", hours(30)),  # one more copy, in Google Drive; the only one that needs the Mac
    "three-way-match.yml": Job("17 13 * * *", hours(30)),  # main, live and the database list
    "answer-test.yml": Job("0 14 * * 1", hours(8 * 24)),  # the 100 questions
}
CLOCK_QUIET = hours(3)  # the clock itself: longer than this means it had stopped
