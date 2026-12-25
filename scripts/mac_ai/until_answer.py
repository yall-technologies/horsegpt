"""Waits for the model program's answer, and stops waiting the moment the one who asked has left."""

import select
import socket
import time


class Left(Exception):
    """The one who asked is gone, so nobody needs the answer."""


def until_answer(asker: socket.socket, model: socket.socket, seconds: float) -> None:
    ends, watched = time.monotonic() + seconds, [asker, model]
    while True:
        ready, _, _ = select.select(watched, [], [], max(0.0, ends - time.monotonic()))
        if model in ready:
            return
        if not ready:
            raise TimeoutError("the model took too long")
        if not asker.recv(1, socket.MSG_PEEK):
            raise Left
        watched = [model]  # it sent something extra: stay on the answer alone
