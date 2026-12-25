"""Questions first: a background job, such as saving facts from pages, starts only while nobody waits for an answer."""

import threading
import time
from collections.abc import Iterator
from contextlib import contextmanager


class Turns:
    def __init__(self) -> None:
        self.change = threading.Condition()
        self.questions = 0
        self.job_on = False

    @contextmanager
    def question(self) -> Iterator[None]:
        with self.change:
            self.questions += 1
        try:
            yield
        finally:
            with self.change:
                self.questions -= 1
                self.change.notify_all()

    def job_may_start(self, wait_seconds: float) -> bool:
        """Takes the one place for background work, or gives up after so many seconds. End it with job_done."""
        until = time.monotonic() + wait_seconds
        with self.change:
            if not self.change.wait_for(lambda: not self.questions and not self.job_on, until - time.monotonic()):
                return False
            self.job_on = True
            return True

    def job_done(self) -> None:
        with self.change:
            self.job_on = False
            self.change.notify_all()
