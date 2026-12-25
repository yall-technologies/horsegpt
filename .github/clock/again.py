"""Asks for the clock's next round. It refuses when this round didn't wait first: without the wait of the "clock"
environment each round would start the next one at once, without end. GitHub's own late schedule restarts a stopped
clock. Usage: python3 .github/clock/again.py"""

import datetime
import os
import sys
import time

import github

SHORTEST_WAIT = datetime.timedelta(minutes=10)
TRIES, PAUSE_SEC = 4, 20
NO_WAIT = 'This round did not wait. Set the wait timer of the "clock" environment (Settings, Environments)'


def waited(asked, now):
    return now - asked >= SHORTEST_WAIT


def ask_again():
    """Tries a few times: one lost request would leave the clock stopped until GitHub's late schedule comes."""
    for left in reversed(range(TRIES)):
        try:
            return github.start("clock.yml")
        except OSError as err:
            if not left:
                raise
            print(f"{err}, trying again")
            time.sleep(PAUSE_SEC)


def main():
    if not waited(github.asked_for(os.environ["GITHUB_RUN_ID"]), datetime.datetime.now(datetime.UTC)):
        print(f"::error::{NO_WAIT}")
        return 1
    ask_again()
    return 0


if __name__ == "__main__":
    sys.exit(main())
