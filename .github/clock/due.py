"""Which times of a schedule have passed. Only what our times use: a number, a list of numbers, or *."""

import datetime

MINUTE = datetime.timedelta(minutes=1)
CATCH_UP = datetime.timedelta(days=1)  # a job missed for longer than this waits for its next time
RANGES = ((0, 59), (0, 23), (1, 31), (1, 12), (0, 6))


def read(schedule):
    """'17 13 * * *' as five sets of numbers. Stops on anything else, so a wrong time is never guessed at."""
    parts = schedule.split()
    if len(parts) != len(RANGES):
        raise ValueError(f"{schedule!r} doesn't have five parts")
    fields = []
    for part, (low, high) in zip(parts, RANGES, strict=True):
        numbers = set(range(low, high + 1)) if part == "*" else {int(n) for n in part.split(",")}
        if min(numbers) < low or max(numbers) > high:
            raise ValueError(f"{part!r} in {schedule!r} is not between {low} and {high}")
        fields.append(numbers)
    return fields


def last_time(schedule, now):
    """The newest time of the schedule within CATCH_UP that is not after `now`; None when there is none."""
    fields = read(schedule)
    moment = now.replace(second=0, microsecond=0)
    while moment > now - CATCH_UP:
        found = (moment.minute, moment.hour, moment.day, moment.month, moment.isoweekday() % 7)
        if all(number in numbers for number, numbers in zip(found, fields, strict=True)):
            return moment
        moment -= MINUTE
    return None


def is_due(schedule, started, now):
    """True when a time has passed that no run answers. `started` is when the job last ran, None when it never did."""
    time = last_time(schedule, now)
    return time is not None and (started is None or started < time)
