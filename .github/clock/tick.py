"""Starts every timed job whose time has passed. One that can't be started doesn't hold up the others.

Usage: python3 .github/clock/tick.py [--look]   (--look only says what it would start)"""

import datetime
import sys

import due
import github
from times import TIMES


def main(look):
    now, failed = datetime.datetime.now(datetime.UTC), False
    for workflow, schedule in TIMES.items():
        try:
            started = github.last_started(workflow)
            wanted = due.is_due(schedule, started, now)
            if wanted and not look:
                github.start(workflow)
            print(f"{workflow}: last started {started}, {'due' if wanted else 'not due'}")
        except (OSError, ValueError, KeyError) as err:
            print(f"::error::{workflow}: {err}")
            failed = True
    return failed


if __name__ == "__main__":
    sys.exit(main("--look" in sys.argv[1:]))
