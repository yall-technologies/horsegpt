#!/usr/bin/env python3
"""Runs on a barn or trailer hub: keeps alerts on disk while there is no signal, then sends them in order.

    some-sensor-reader | python3 ranchwatch_bridge.py --url https://horsegpt.com/api/sensors --store alerts.db

One alert per line on stdin. The sensor's key comes from RANCHWATCH_KEY. Standard library only.
"""

import argparse
import json
import os
import queue
import sqlite3
import sys
import threading
import time
from datetime import UTC, datetime
from http.client import HTTPConnection, HTTPException, HTTPSConnection
from urllib.parse import urlsplit

BATCH = 200
TITLE_MAX = 120
TIMEOUT_S = 10
NS_PER_US = 1000
OK = 200
RETRY_LATER = {408, 425, 429, 500, 502, 503, 504}


class Bridge:
    """A numbered queue on disk. An alert leaves it only after the site says it has it."""

    def __init__(self, url: str, key: str, store: str):
        self.site, self.key = urlsplit(url), key
        self.db = sqlite3.connect(store)
        self.db.execute("create table if not exists kept (seq integer primary key, at text, title text)")
        self.db.execute("create table if not exists last_number (seq integer)")
        self.db.commit()

    def keep(self, title: str, at: datetime | None = None) -> None:
        when = (at or datetime.now(UTC)).isoformat()
        # Numbers follow the clock, so a hub with a new disk never reuses one. They never go back.
        (last,) = self.db.execute("select coalesce(max(seq), 0) from last_number").fetchone()
        seq = max(last + 1, time.time_ns() // NS_PER_US)
        self.db.execute("insert into kept (seq, at, title) values (?, ?, ?)", (seq, when, title.strip()[:TITLE_MAX]))
        self.db.execute("delete from last_number")
        self.db.execute("insert into last_number (seq) values (?)", (seq,))
        self.db.commit()

    def send(self, battery: int | None = None) -> bool:
        """Sends everything kept, oldest first, or a plain "I'm here". False means no signal: it stays kept."""
        while True:
            rows = self.db.execute("select seq, at, title from kept order by seq limit ?", (BATCH,)).fetchall()
            alerts = [{"seq": seq, "at": at, "title": title} for seq, at, title in rows]
            if not self._post({"battery": battery, "alerts": alerts}):
                return False
            if rows:
                self.db.execute("delete from kept where seq <= ?", (rows[-1][0],))
                self.db.commit()
            if len(rows) < BATCH:
                return True

    def _post(self, body: dict) -> bool:
        connect = HTTPConnection if self.site.scheme == "http" else HTTPSConnection
        door = connect(self.site.netloc, timeout=TIMEOUT_S)
        headers = {"Authorization": f"Bearer {self.key}", "Content-Type": "application/json"}
        try:
            door.request("POST", self.site.path, json.dumps(body), headers)
            status = door.getresponse().status
        except (OSError, HTTPException):
            return False
        finally:
            door.close()
        if status != OK and status not in RETRY_LATER:
            raise SystemExit(f"The site refused this sensor ({status}). Its alerts are still kept.")
        return status == OK


def read_lines(lines: queue.Queue) -> None:
    for line in sys.stdin:
        lines.put(line)
    lines.put(None)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", required=True)
    parser.add_argument("--store", default="ranchwatch.db")
    parser.add_argument("--every", type=float, default=60, help="seconds between messages when nothing happens")
    args = parser.parse_args()
    bridge = Bridge(args.url, os.environ["RANCHWATCH_KEY"], args.store)
    lines: queue.Queue = queue.Queue()
    threading.Thread(target=read_lines, args=(lines,), daemon=True).start()
    bridge.send()
    while True:
        try:
            line = lines.get(timeout=args.every)
        except queue.Empty:
            line = ""
        if line is not None and line.strip():
            bridge.keep(line)
        if lines.empty():
            bridge.send()
        if line is None:
            return


if __name__ == "__main__":
    main()
