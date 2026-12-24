"""Read the event blocks of one WPRA schedule page.

Each block's id ("rodeo24035") is the number WPRA's results use too."""

import datetime
import html
import re
from urllib.parse import quote, urljoin

BLOCK = re.compile(r'<div class="rodeo" id="rodeo(\d+)"[^>]*>(.*?)</div>', re.S)
HEAD = re.compile(r"<strong>(.*?)</strong>", re.S)
DATES = re.compile(r"(\d{1,2}/\d{1,2}/\d{4})")
STATE = re.compile(r",\s*([A-Z]{2})\s*$")
NAME = re.compile(r'<span class="rodeo-name">(.*?)</span>', re.S)
STATUS = re.compile(r'<span class="status[^"]*">(.*?)</span>', re.S)
APPROVALS = re.compile(r'<ul class="approvals">(.*?)</ul>', re.S)
RACES = re.compile(r'<ul class="races">(.*?)</ul>', re.S)
ITEM = re.compile(r"<li>(.*?)</li>", re.S)
LINK = re.compile(r'<a\b[^>]*href="([^"]+)"[^>]*>(.*?)</a>', re.S)
LABEL = re.compile(r"^([A-Z][A-Za-z/&' -]{1,38}?):\s+(.*)$", re.S)
KIND = re.compile(r"\s+-\s+(Jackpot|Rodeo|Pro Rodeo)\s*$", re.I)
REVISED = re.compile(r'<span class="status revised">.*?</span>\s*(?:\(([\d/]+)\))?', re.S | re.I)
LONG = {"EOO": "Entries open", "EC": "Entries close", "Perfs/Time": "Performances", "Perfs": "Performances"}
OWN = {
    "Producer Name",
    "Producer",
    "Arena",
    "Location",
    "Stock Contractor",
    "Rodeo Documents",
    "Event / Entry Fee / Added Money",
}


def text(part):
    """Visible words of a piece of HTML on one line."""
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", part))).strip()


def iso(value):
    """'11/29/2026' as '2026-11-29'; None when it is no real date."""
    try:
        return datetime.datetime.strptime(value, "%m/%d/%Y").replace(tzinfo=datetime.UTC).date().isoformat()
    except (TypeError, ValueError):
        return None


def link(page_url, href):
    """A full https address with its spaces encoded."""
    full = quote(urljoin(page_url, html.unescape(href)), safe=":/?&=#%+,;@")
    return "https://" + full.removeprefix("http://") if full.startswith("http://") else full


def fields(body):
    """Every 'Label: value' of a block, in page order. A line with no label belongs to the one before it."""
    out = []
    for piece in re.split(r"<br\s*/?>|</li>|</ul>|</div>", body):
        line = text(piece)
        found = LABEL.match(line + " ")
        if found:
            out.append([found[1].strip(), found[2].strip()])
        elif line and out:
            out[-1][1] = f"{out[-1][1]} {line}".strip()
    return [(k, v) for k, v in out if v]


def event(number, block, page_url):
    """One event as a row for raw.wpra_events."""
    changed = [d for d in map(iso, (m[1] for m in REVISED.finditer(block))) if d]
    body = REVISED.sub(" ", block)
    head = HEAD.search(body)
    where = text(head[1]) if head else ""
    days = [d for d in map(iso, DATES.findall(where)) if d]
    town = DATES.split(where)[0].strip(" -")
    state = STATE.search(town)
    name, status, approvals, races = (rx.search(body) for rx in (NAME, STATUS, APPROVALS, RACES))
    after = body[name.end() :] if name else body[head.end() if head else 0 :]
    lines = fields(RACES.sub("", after))
    first = {}
    for key, value in lines:
        first.setdefault(key, value)
    details = [["Approved as", ", ".join(text(x) for x in ITEM.findall(approvals[1]))]] if approvals else []
    details += [["Class, entry fee, added money", "\n".join(text(x) for x in ITEM.findall(races[1]))]] if races else []
    details += [[LONG.get(k, k), v] for k, v in lines if k not in OWN]
    if status and text(status[1]).lower() != "approved":
        details.insert(0, ["Status", text(status[1]).capitalize()])
    if changed:
        details.insert(0, ["Last changed", datetime.date.fromisoformat(max(changed)).strftime("%B %-d, %Y")])
    files = {link(page_url, h): text(t) or "File" for h, t in LINK.findall(body)}
    return {
        "wpra_id": number,
        "name": text(name[1]) or None if name else None,
        "kind": kind[1] if (kind := KIND.search(first.get("Producer Name", ""))) else None,
        "start_date": days[0] if days else None,
        "end_date": days[-1] if days else None,
        "city": STATE.sub("", town).strip() or None,
        "state": state[1] if state else None,
        "venue": first.get("Arena"),
        "address": first.get("Location"),
        "producer": KIND.sub("", first.get("Producer Name") or first.get("Producer") or "") or None,
        "stock_contractor": first.get("Stock Contractor"),
        "details": [d for d in details if d[1]],
        "files": [{"name": n, "url": u} for u, n in files.items() if u.startswith("https://")],
        "source_url": f"{page_url}#rodeo{number}",
    }


def events(page, page_url):
    """Every event on a schedule page."""
    return [event(m[1], m[2], page_url) for m in BLOCK.finditer(page)]
