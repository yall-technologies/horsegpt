"""Fetch one address and hold the answer against its rule."""

from __future__ import annotations

import http.client
import json
import re
import ssl
from dataclasses import dataclass
from urllib.parse import urljoin, urlsplit

from .rules import Rule

TIMEOUT_S = 20
TRIES = 3  # only for no answer at all; a wrong answer is never asked again
ASSET = re.compile(r'/_next/static/[^"\s\\]+?\.(?:js|css)')


@dataclass(frozen=True)
class Answer:
    status: int
    headers: dict[str, str]
    text: str


def fetch(host: str, path: str, via: str = "") -> Answer:
    """GET without following redirects. `via` sends the request to a test server but keeps the host's name."""
    target = urlsplit(via) if via else urlsplit(f"https://{host}")
    fault: Exception | None = None
    for _ in range(TRIES):
        if target.scheme == "https":
            link = http.client.HTTPSConnection(target.netloc, timeout=TIMEOUT_S, context=ssl.create_default_context())
        else:
            link = http.client.HTTPConnection(target.netloc, timeout=TIMEOUT_S)
        try:
            link.request("GET", path, headers={"Host": host, "User-Agent": "live-smoke"})
            got = link.getresponse()
            body = got.read().decode("utf-8", "replace")
            return Answer(got.status, {k.lower(): v for k, v in got.getheaders()}, body)
        except (OSError, http.client.HTTPException) as err:
            fault = err
        finally:
            link.close()
    raise ConnectionError(f"no answer after {TRIES} tries: {fault}")


def faults(rule: Rule, got: Answer) -> list[str]:
    bad = []
    if got.status != rule.status:
        bad.append(f"status {got.status}, expected {rule.status}")
    if rule.has and rule.has not in got.text:
        bad.append(f"the words {rule.has!r} are missing")
    if rule.to:
        to = urljoin(f"https://{rule.host}{rule.path}", got.headers.get("location", ""))
        if to != rule.to:
            bad.append(f"leads to {to}, expected {rule.to}")
    bad += [f"header {name} is missing" for name in rule.headers if name not in got.headers]
    if rule.healthy:
        try:
            body = json.loads(got.text)
        except ValueError:
            body = {}
        bad += [f"{name} is not healthy" for name in rule.healthy if body.get(name) is not True]
    return bad


def assets(page: Answer) -> list[str]:
    """The scripts and styles a page asks for. A release that lost them shows a page that can't be used."""
    return sorted(set(ASSET.findall(page.text)))
