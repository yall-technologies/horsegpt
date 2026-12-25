"""Starts every timed job whose time has passed. One that can't be started doesn't hold up the others.

Usage: python3 .github/clock/tick.py [--look]   (--look only says what it would start)"""

import datetime
import sys

import due
import github
from times import TIMES


def tick(workflow, schedule, now, look):
    """Starts one job if it is due, and says what it did."""
    started = github.moment(github.runs(workflow)[0]["created_at"])
    if not due.is_due(schedule, started, now):
        return f"not due, last started {started}"
    if not github.switched_on(workflow):
        return "due, but switched off on GitHub, so left alone"
    if not look:
        github.start(workflow)
    return f"due, last started {started}"


def main(look):
    now, failed = datetime.datetime.now(datetime.UTC), False
    for workflow, schedule in TIMES.items():
        try:
            print(f"{workflow}: {tick(workflow, schedule, now, look)}")
        except (OSError, ValueError, KeyError) as err:
            print(f"::error::{workflow}: {err}")
            failed = True
    return failed


if __name__ == "__main__":
    sys.exit(main("--look" in sys.argv[1:]))
