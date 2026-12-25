"""Read one Better Barrel Races show page: name, dates, town, arena, address, producer and the entry notes.

The number at the end of the page's address is the one its results use too ("bbr-53800")."""

import datetime
import html
import re

HEAD = re.compile(r'<h4 class="alert[^"]*">(.*?)</h4>', re.S)
ROW = re.compile(r"<tr>\s*<td[^>]*>(.*?)</td>\s*<td[^>]*>(.*?)</td>\s*</tr>", re.S)
BREAK = re.compile(r"<br\s*/?>")
MAP = re.compile(r'<a href="https://www\.google\.com/maps.*?</a>', re.S)
TOWN = re.compile(r"^(.*?),\s*([A-Z]{2})$")
DAYS = re.compile(r"^([A-Z][a-z]{2}) (\d{1,2})(?:, (\d{4}))?(?:-(?:([A-Z][a-z]{2}) )?(\d{1,2}))?, (\d{4})$")
NOTHING = re.compile(r"^\$?0*(\.0*)?$")


def text(part):
    """Visible words of a piece of HTML, its line breaks kept."""
    lines = (re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]*>", " ", x))).strip() for x in BREAK.split(part))
    return "\n".join(x for x in lines if x) or None


def dates(words):
    """First and last day of 'Sep 29-Oct 1, 2023'; two Nones when it says something else."""
    got = DAYS.match(words or "")
    if not got:
        return None, None
    month, first, first_year, last_month, last, year = got.groups()
    try:
        end = datetime.datetime.strptime(f"{last_month or month} {last or first} {year}", "%b %d %Y").date()  # noqa: DTZ007
        start = datetime.datetime.strptime(f"{month} {first} {first_year or year}", "%b %d %Y").date()  # noqa: DTZ007
    except ValueError:
        return None, None
    if start > end:  # "Dec 30-Jan 1, 2024" starts the year before
        start = start.replace(year=start.year - 1)
    return start.isoformat(), end.isoformat()


def groups(table):
    """{label: [cells]}: a row with no label belongs to the one before it."""
    out, label = {}, ""
    for name, cell in ROW.findall(table):
        label = (text(name) or "").rstrip(":") or label
        out.setdefault(label, []).append(cell)
    return out


def after(lines, word):
    """What stands behind 'Phone:' in the contact lines."""
    return next((x.split(":", 1)[1].strip() for x in lines if x.startswith(word + ":")), "") or None


def show(page, url):
    """One show as a row for raw.bbr_shows, or None when the page holds none."""
    head = HEAD.search(page)
    if not head:
        return None
    name, when, where = [*(text(x) for x in BREAK.split(head[1])), None, None, None][:3]
    if not name:  # a number no show has: the site prints an empty page dated 1970
        return None
    cells = groups(page[head.end() :].split("</table>")[0])
    first, last = dates(when)
    town = TOWN.match(where or "")
    place = [text(MAP.sub("", c)) for c in cells.get("Facility", [])] + [None, None]
    if (place[1] or "").endswith("not Available"):
        place[1] = None
    producer = (text("".join(cells.get("Producer", []))) or "").split("\n")
    contact = (text("".join(cells.get("Contact Info", []))) or "").split("\n")
    # company, person, street, town: a page with no company starts with the person
    said = [text(x) for x in BREAK.split("".join(cells.get("Producer", [])))] + [None, None]
    added = text("".join(cells.get("Added Money", [])))
    return {
        "event_id": "bbr-" + url.rstrip("/").rsplit("/", 1)[-1],
        "name": name,
        "dates": when,
        "start_date": first,
        "end_date": last,
        "city": town[1] if town else where,
        "state": town[2] if town else None,
        "venue": place[0],
        "address": place[1].replace("\n", ", ") if place[1] else None,
        "producer": said[0] or said[1],
        "producer_person": said[1],
        "producer_address": ", ".join(x for x in producer if x not in said[:2]) or None,
        "phone": after(contact, "Phone"),
        "alt_phone": after(contact, "Alt Phone"),
        "email": after(contact, "E-Mail"),
        "website": after(contact, "Website"),
        "added_money": None if NOTHING.match(added or "0") else added,
        "event_info": text("".join(cells.get("Event Info", []))),
        "source_url": url,
    }
