"""Read-only client for the Australian Professional Rodeo Association (prorodeo.com.au, WordPress).

Results are posted as PDF "Final Results Listing" files. The public media feed (wp-json/wp/v2/media, PDFs whose
name mentions results) lists them; each is read with pdftotext -layout and its rows parsed: event, round, place,
competitor, livestock or standings code, score or time, prize money, bonus. robots.txt allows these paths.
One request at a time with a 1.5 second pause.
"""

import re
import subprocess
import time

import requests

SITE = "https://prorodeo.com.au/"
PAUSE_SECONDS = 1.5
ROW = re.compile(
    r"^\s*(?P<event>[A-Z0-9][A-Z0-9 &'/()-]+?)?\s{2,}(?P<round>\d+)\s+(?P<place>\d+)\s+(?P<name>\S.*?)"
    r"(?:\s{2,}(?P<code>\S.*?))?\s{2,}(?P<mark>[\d.]+|NT|DQ|NS)?\s+\$(?P<money>[\d,.]+)\s+\$(?P<bonus>[\d,.]+)\s*$"
)


LISTING = re.compile(
    r"^\s*(?:(?P<event>[A-Za-z][A-Za-z &']+?)\s{2,})?(?:(?P<round>\d+|Pool [A-Z]|Final)\s{2,})?"
    r"(?P<place>\d+)\s{2,}(?P<name>\S.*?)(?:\s{2,}(?P<rest>\S.*?))??\s{2,}(?P<mark>[\d.]+|NT|DQ|NS)?\s*"
    r"\$(?P<money>[\d,.]+)(?:\s+\$(?P<bonus>[\d,.]+))?\s*$"
)


def get(url, params=None):
    time.sleep(PAUSE_SECONDS)
    resp = requests.get(url, params=params, timeout=120, headers={"User-Agent": "Mozilla/5.0"})
    if resp.status_code in (403, 429):
        raise RuntimeError(f"BLOCKED: {resp.status_code} {resp.url}")
    resp.raise_for_status()
    return resp


def result_pdfs():
    out, page = [], 1
    while True:
        resp = get(
            SITE + "wp-json/wp/v2/media",
            {
                "mime_type": "application/pdf",
                "search": "result",
                "per_page": 100,
                "page": page,
                "_fields": "id,date,source_url,title",
            },
        )
        out += [m for m in resp.json() if "result" in m["source_url"].lower()]
        if page >= int(resp.headers.get("X-WP-TotalPages", 1)):
            return out
        page += 1


def pdf_text(path):
    return subprocess.run(["pdftotext", "-layout", path, "-"], capture_output=True, text=True, check=True).stdout


def rows(text):
    """Parsed result rows; the event name carries down until the next one."""
    event, prev_named, out = None, False, []
    for line in text.splitlines():
        m = ROW.match(line)
        if not m:
            prev_named = False
            continue
        word = (m.group("event") or "").strip()
        if word:
            if prev_named and event:
                event = f"{event} {word}"
                out[-1]["event"] = event
            else:
                event = word
        prev_named = bool(word) and not prev_named
        code, mark = (m.group("code") or "").strip() or None, m.group("mark")
        if mark is None and code and re.fullmatch(r"[\d.]+|NT|DQ|NS", code):
            code, mark = None, code
        out.append(
            {
                "event": event,
                "round": int(m.group("round")),
                "place": int(m.group("place")),
                "name": m.group("name").strip(),
                "code": code,
                "mark": mark,
                "money": float(m.group("money").replace(",", "")),
                "bonus": float(m.group("bonus").replace(",", "")),
            }
        )
    return out or listing_rows(text)


def listing_rows(text):
    """Second layout ("Results Listing", one money column, pools): event and round carry down. A pool or final
    goes into the event label, since round is a number; livestock code and name go into code."""
    event, rnd, out = None, None, []
    for line in text.splitlines():
        m = LISTING.match(line)
        if not m:
            continue
        word = (m["event"] or "").strip()
        if re.fullmatch(r"Finals?|Pool [A-Z]", word) and not m["round"]:
            rnd = word
        else:
            event = word or event
            rnd = m["round"] or rnd
        money = float(m["money"].replace(",", ""))
        out.append(
            {
                "event": event if (rnd or "").isdigit() or not rnd else f"{event} ({rnd})",
                "round": int(rnd) if (rnd or "").isdigit() else None,
                "place": int(m["place"]),
                "name": m["name"].strip(),
                "code": " / ".join(re.split(r"\s{2,}", m["rest"])) if m["rest"] else None,
                "mark": m["mark"],
                "money": money,
                "bonus": float(m["bonus"].replace(",", "")) if m["bonus"] else None,
            }
        )
    return out
