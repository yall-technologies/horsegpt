"""Stops the model the moment the one who asked has left, whether it is still reading or already writing."""

import select
import socket
import threading
from collections.abc import Iterator
from contextlib import contextmanager


def _watch(asker: socket.socket, model: socket.socket, finished: socket.socket) -> None:
    ready, _, _ = select.select([asker, finished], [], [])
    if finished in ready:
        return
    try:
        here = bool(asker.recv(1, socket.MSG_PEEK))
    except OSError:
        here = False
    if not here:
        model.shutdown(socket.SHUT_RDWR)


@contextmanager
def while_asked(asker: socket.socket, model: socket.socket) -> Iterator[None]:
    finished, tell = socket.socketpair()
    watcher = threading.Thread(target=_watch, args=(asker, model, finished), daemon=True)
    watcher.start()
    try:
        yield
    finally:
        tell.close()  # wakes the watcher at once
        watcher.join()
        finished.close()
