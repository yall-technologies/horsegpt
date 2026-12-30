"""One folder of the private bucket in yalls-backend, for GitHub jobs. No saved key: each call shows the short-lived
pass GitHub signs for the running job (the job needs `permissions: id-token: write`), and the function cloud-store
(web/supabase/yalls-backend/functions/cloud-store) says which job may use which folder.

A file goes up in parts, because the project takes at most 50 MB a file."""

from __future__ import annotations

import hashlib
import http.client
import json
import os
import re
import tempfile
import time
import urllib.parse
from http import HTTPStatus
from pathlib import Path

AUDIENCE = "horsegpt-cloud-store"
PART_BYTES = 40 * 1024 * 1024
TRIES, PAUSE_SEC, TIMEOUT_SEC = 6, 5, 300
LONGEST_WAIT_SEC = 60  # when the other side says how long to wait
PART = re.compile(r"\.part(\d{3})$")


def checksum(path: Path) -> str:
    with path.open("rb") as handle:
        return hashlib.file_digest(handle, "sha256").hexdigest()


class CloudError(Exception):
    """The bucket or GitHub's pass can't be used, or a file isn't whole."""


class AlreadyThere(CloudError):
    """The storage holds a file of this name. Backups are never written over."""


def _send(url: str, method: str = "GET", data: bytes | None = None, headers: dict[str, str] | None = None) -> bytes:
    """One request. Tries again when the other side is down or busy, never when it says no. Errors never print the
    address: a link to a file is a key to it."""
    at = urllib.parse.urlsplit(url)
    if at.scheme != "https" and at.hostname != "127.0.0.1":  # the tests' own server is the only one without
        raise CloudError("only https addresses are used")
    connect = http.client.HTTPSConnection if at.scheme == "https" else http.client.HTTPConnection
    for attempt in range(1, TRIES + 1):
        wait = PAUSE_SEC * attempt
        line = connect(at.netloc, timeout=TIMEOUT_SEC)
        try:
            line.request(method, urllib.parse.urlunsplit(("", "", at.path, at.query, "")), data, headers or {})
            answer = line.getresponse()
            body, said = answer.read(), f"{answer.status}"
            if answer.status < HTTPStatus.MULTIPLE_CHOICES:
                return body
            if answer.status == HTTPStatus.TOO_MANY_REQUESTS:
                asked = answer.headers.get("Retry-After") or ""
                wait = max(wait, min(int(asked), LONGEST_WAIT_SEC)) if asked.isdecimal() else wait
            elif answer.status < HTTPStatus.INTERNAL_SERVER_ERROR:
                words = body[:300].decode(errors="replace")
                there = answer.status == HTTPStatus.CONFLICT or "Duplicate" in words
                raise (AlreadyThere if there else CloudError)(f"{method}: {said} {words}")
        except (OSError, http.client.HTTPException) as err:
            said = type(err).__name__
        finally:
            line.close()
        if attempt < TRIES:
            time.sleep(wait)
    raise CloudError(f"{method}: {said} after {TRIES} tries")


def github_pass() -> str:
    try:
        url, token = os.environ["ACTIONS_ID_TOKEN_REQUEST_URL"], os.environ["ACTIONS_ID_TOKEN_REQUEST_TOKEN"]
    except KeyError:
        raise CloudError("GitHub gave this job no pass: it needs the permission id-token: write") from None
    asked = _send(f"{url}&audience={AUDIENCE}", headers={"Authorization": f"Bearer {token}"})
    return str(json.loads(asked)["value"])


class CloudStore:
    def __init__(self, folder: str, url: str | None = None) -> None:
        self.folder = folder
        self.url = (url or os.environ.get("CLOUD_STORE_URL") or "").rstrip("/")
        if not self.url:
            raise CloudError("CLOUD_STORE_URL is not set")
        self.files_at = self.url.rsplit("/functions/v1/", 1)[0] + "/storage/v1"

    def _ask(self, op: str, **more: object) -> dict:
        body = json.dumps({"op": op, "folder": self.folder, **more}).encode()
        headers = {"Authorization": f"Bearer {github_pass()}", "Content-Type": "application/json"}
        return json.loads(_send(self.url, "POST", body, headers))

    def parts(self) -> dict[str, list[str]]:
        """Every saved file with its parts in order."""
        found: dict[str, list[str]] = {}
        for name in sorted(f["name"] for f in self._ask("list")["files"]):
            found.setdefault(PART.sub("", name), []).append(name)
        return found

    def put(self, path: Path) -> None:
        count = max(1, -(-path.stat().st_size // PART_BYTES))
        names = [f"{path.name}.part{n:03}" for n in range(count)] if count > 1 else [path.name]
        links = self._ask("put", names=names)["links"]
        with path.open("rb") as handle:
            for name in names:
                part = handle.read(PART_BYTES)
                try:
                    _send(self.files_at + links[name], "PUT", part, {"Content-Type": "application/octet-stream"})
                except AlreadyThere:  # free when the link was made: our first try got in and its answer was lost
                    if self._read(name) != part:
                        raise

    def _read(self, name: str) -> bytes:
        return _send(self.files_at + self._ask("get", names=[name])["links"][name])

    def get(self, name: str, folder: Path) -> Path:
        parts = self.parts().get(name)
        if not parts:
            raise CloudError(f"not in the cloud: {name}")
        links, dest = self._ask("get", names=parts)["links"], folder / name
        with dest.open("wb") as handle:
            for part in parts:
                handle.write(_send(self.files_at + links[part]))
        return dest

    def put_and_check(self, path: Path) -> None:
        """Saves a file, brings it back once and compares: what is kept is what was made here."""
        self.put(path)
        with tempfile.TemporaryDirectory(dir=path.parent) as tmp:
            if checksum(self.get(path.name, Path(tmp))) != checksum(path):
                raise CloudError(f"{path.name}: the saved copy is not the file that was sent")

    def remove(self, name: str) -> None:
        if parts := self.parts().get(name):
            self._ask("remove", names=parts)

    def trim(self, keep: int) -> list[str]:
        return list(self._ask("trim", keep=keep)["removed"])
