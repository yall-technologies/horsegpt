"""The cattle and timed classes at the back of a sheet: the registration number stands between horse and rider."""

import re

import cells

REG = r"(?:Q|A[X\d]?|PR)[- ]?\d{3,}"
STARTS = re.compile(r"^\s*AQHA\s{3,}\S.*CAMPDRAFT\s*$|^\s*Timed Events Results")
DRAFT = re.compile(r"^\s*AQHA\s{3,}(\S.*CAMPDRAFT)\s*$")
ONE = rf"(\S.*?)\s{{2,}}({REG})\s+(\S+)\s+([A-Z][\w'-]+)"
ROW = re.compile(rf"^(?:(\S.*?)\s{{3,}})?\s*((?:equal )?\d+(?:st|nd|rd|th)?)\s+{ONE}(.*)$")
PARTNER = re.compile(rf"^\s+{ONE}(.*)$")
TIMED = re.compile(r"barrel|breakaway|roping", re.IGNORECASE)


def heading(line):
    """The class a campdraft heading names."""
    said = DRAFT.match(line)
    return said and said.group(1).title()


def rows(line, now):
    """The placing on one line, or the two of a roping team; empty when the line isn't one of these."""
    said = ROW.match(line)
    if not said:
        return []
    event, place, *first, rest = said.groups()
    if not event and "campdraft" not in (now.get("class_name") or "").lower():
        return []
    ran = [first]
    if pair := PARTNER.match(rest):
        *second, rest = pair.groups()
        ran.append(second)
    name = event or now["class_name"]
    marks = [float(m) for m in re.findall(r"(?<!\S)\d+(?:\.\d+)?(?!\S)", rest)]
    mark = "time_sec" if TIMED.search(name) else "score"
    _, n, _ = cells.place(place.replace("equal ", "Eq"))
    keep = {**now, "class_key": f"{name}|{now['class_key']}"} if event else now
    return [
        {**keep, "class_name": name, "place": n, "place_raw": place, "horse": h, "reg_no": reg, "rider": f"{a} {b}"}
        | ({mark: marks[-1]} if marks else {})
        for h, reg, a, b in ran
    ]
