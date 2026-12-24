"""What one rider does at a show: opens the event, enters a class with the real form, then watches live results.

Watching works as in the app: it asks what changed and reads only that.
"""

import asyncio
import random
import re
import time
from html.parser import HTMLParser

import aiohttp

EVENT_PATH = "/events/sample-load-show"
RESULTS_TEXT = "Sample Rider 150"
ENTERED_TEXT = "Entry sent to the show office"
EVENT_ID = "30000000-0000-4000-8000-000000000001"
STAMP = re.compile(r'\\?"stamp\\?":\\?"([0-9a-f]{32})\.([0-9a-f]{32})')
CHANCE = random.SystemRandom()
OPEN_CLASSES = range(2, 7)
SERVER_ERROR = 500


class EntryForm(HTMLParser):
    """Reads the hidden fields of the form that holds the class picker, as a browser would send them."""

    def __init__(self) -> None:
        super().__init__()
        self._hidden: dict[str, str] = {}
        self.fields: dict[str, str] | None = None

    def handle_starttag(self, tag: str, attrs: list) -> None:
        a = dict(attrs)
        if tag == "form":
            self._hidden = {}
        elif tag == "input" and a.get("type") == "hidden" and a.get("name"):
            self._hidden[a["name"]] = a.get("value") or ""
        elif tag == "select" and a.get("id") == "en-class":
            self.fields = self._hidden


class Tally:
    def __init__(self) -> None:
        self.rows: list[tuple[str, float, str]] = []

    def add(self, step: str, seconds: float, outcome: str) -> None:
        self.rows.append((step, seconds, outcome))


def marks_on(page: str) -> tuple[str, str]:
    """The page's two marks (whole page, live board); empty when they aren't there."""
    found = STAMP.search(page)
    return (found.group(1), found.group(2)) if found else ("", "")


async def ask(http: aiohttp.ClientSession, tally: Tally, step: str, method: str, url: str, expect: str, **kw) -> str:
    started = time.perf_counter()
    text, outcome = "", "ok"
    try:
        async with http.request(method, url, **kw) as r:
            text = await r.text()
            if r.status >= SERVER_ERROR:
                outcome = f"server error {r.status}"
            elif r.status != 200:
                outcome = f"answer {r.status}"
            elif expect not in text:
                outcome = "wrong page"
    except (TimeoutError, aiohttp.ClientError) as e:
        outcome = type(e).__name__
    tally.add(step, time.perf_counter() - started, outcome)
    return text


async def ride(
    http: aiohttp.ClientSession,
    tally: Tally,
    base: str,
    n: int,
    cookie: str,
    ends_at: float,
    arrive_s: float,
    pause_s: tuple[float, float],
) -> None:
    url, headers = base + EVENT_PATH, {"cookie": cookie}
    await asyncio.sleep(CHANCE.uniform(0, arrive_s))
    page = await ask(http, tally, "open the event", "GET", url, "en-class", headers=headers)
    form = EntryForm()
    form.feed(page)
    await asyncio.sleep(CHANCE.uniform(*pause_s))
    if form.fields is None:
        tally.add("send an entry", 0, "no form on the page")
    else:
        data = aiohttp.FormData(default_to_multipart=True)
        sent = {
            **form.fields,
            "class": f"40000000-0000-4000-8000-{CHANCE.choice(OPEN_CLASSES):012d}",
            "horse": f"20000000-0000-4000-8000-{n:012d}",
            "horse_name": "",
            "rider_name": f"Sample Rider {n}",
            "start_pref": "none",
            "notes": "",
        }
        for k, v in sent.items():
            data.add_field(k, v)
        page = await ask(
            http, tally, "send an entry", "POST", url, ENTERED_TEXT, data=data, headers={**headers, "origin": base}
        )
    page_mark, board_mark = marks_on(page)
    while time.monotonic() < ends_at:
        await asyncio.sleep(CHANCE.uniform(*pause_s))
        now_page, now_board = marks_on(
            await ask(
                http,
                tally,
                "ask what changed",
                "GET",
                f"{base}/api/events/{EVENT_ID}/stamp",
                '"stamp"',
                headers=headers,
            )
        )
        if not now_page:
            continue
        if now_page != page_mark:
            page_mark, board_mark = marks_on(
                await ask(http, tally, "reload the event", "GET", url, RESULTS_TEXT, headers=headers)
            )
        elif now_board != board_mark:
            await ask(
                http,
                tally,
                "read the live board",
                "GET",
                f"{base}/api/events/{EVENT_ID}/live",
                RESULTS_TEXT,
                headers=headers,
            )
            board_mark = now_board
