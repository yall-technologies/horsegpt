"""Read an Australian Quarter Horse show's results sheet (the text of its PDF) into one row per placing.

Three layouts, told apart by their own words: the programme report (Place, Horse, Rider, Owner), the show office's
sheet (Horses name in full, Owners name, Rider/Handler) and the 2017 list with member numbers.
A line that can't be read for sure is returned as unread, never guessed.
"""

import re

import cells
import fix
import worked

CLASS = (
    re.compile(
        r"^\s*\d{0,2}\s*Event(?: Name)?\s*:?\s+(?P<no>[A-Z]{1,2}|\d+[A-Z]?)\b\s*:?\s*(?P<name>\S.*?)(?:\s{2,}.*)?$"
    ),
    re.compile(r"^\s*(?P<no>\d+[A-Z]*)?\s*(?P<name>\S.*?)\s{2,}No Entries:\s*(?P<n>\d*)$"),
    re.compile(r"^(?:\s*PLACINGS)?\s{4,}(?P<no>\d+[A-Z]?)\s+(?P<name>(?:[A-Z(]|\d+ ?y).*)$"),
    re.compile(r"^\s{4,}(?P<no>)(?P<name>Grand Champion .*)$"),
)
ENTRIES = re.compile(r"(?:CLASS:?|ENTRIES(?: IN CLASS:?)?)\s*:?\s*(\d+)\s*$|^\s*(\d+)\s+in class", re.IGNORECASE)
JUDGE = re.compile(r"Judges? Name:\s*(.*?)(?:\s{2,}|$)")
NOISE = re.compile(
    r"^(?:HORSES NAME IN FULL$|\d+(?:st|nd|rd|th) -|Page \d|Updated |Show Name|\(\d+/|Programme Results|"
    r"Application No|Judge|Sponsore?d|Place\b|PLACING|REGO|\#|DRAW|DNP|DQ$|"
    r"IN L?C|NO\.? ?IN|NUMBER|ENTRIES|Location|Dates?:|\d+ in class|Q\d+ (?:NATIONAL|Results)|HORSE\b)",
    re.IGNORECASE,
)
LISTED = re.compile(
    r"^(?:\s{0,6}(?P<class_no>\d+[A-Z]?)(?=\s))?\s+(?:(?P<place>(?:EQ ?)?\d+)\s{2,})?(?:(?P<draw>\d+) )?"
    r"(?P<horse>[^\d\s].*?)\s{2,}"
    r"(?:Q\s{2,})?(?:(?P<reg_no>[A-Z]{1,2}[ -]?\d+|\d{5,7})\s+)?"
    r"(?P<owner>(?![A-Z]{1,2}[ -]?\d)[^\d\s]\S*(?: \S+)*?)"
    r"(?:(?:\s{2,}|\s+\d{5,6}\s)(?:\d{5,6}\s+)?(?P<rider>[^\d\s].*?))?(?:\s+\d{5,6})?\s*$"
)


def heading(line, listed):
    """A class heading's number, name, entries and judge; None when the line isn't one."""
    for shape in CLASS[:2] if not listed else CLASS:
        if said := shape.match(line):
            got = said.groupdict()
            name = re.split(r"\s{2,}|\s*Judges? Name:", got["name"].strip())[0]
            judge = JUDGE.search(line)
            entries = int(got["n"]) if got.get("n") else None
            return {
                "class_no": got["no"] or None,
                "class_name": name,
                "entries": entries,
                "judge": judge and judge.group(1) or None,
            }
    return None


def placing(line, cols):
    """One placing under known headings, its place empty when none is printed; None when no horse stands there."""
    raw, n, end = cells.place(line) or (None, None, 0)
    if NOISE.match(line[end:].strip()):
        return None
    line = " " * end + line[end:]
    draw = None
    if raw and (said := re.match(r"\s+(\d{1,3})\s{2,}", line)) and said.end() <= cols[0][1] + cells.NEAR:
        draw, line = said.group(1), " " * said.end() + line[said.end() :]
    got = cells.columns(line, cols)
    sure = got.get("horse") and (raw or got.get("rider"))
    return {"place": n, "place_raw": raw, "draw": draw, **got} if sure else None


class Sheet:
    """A sheet read line by line: the class and the columns that hold for the next placing, and what came out."""

    def __init__(self, text):
        self.rows, self.unread, self.cols, self.now = [], [], [], {"class_key": 0}
        self.back = False
        self.numbered = bool(re.search(r"\bExhibitor\b", text))
        self.listed = self.numbered or "Rider/Handler" in text and "in Class" in text
        for number, line in enumerate(text.replace("\f", "").split("\n"), 1):
            if line.strip():
                self.line(number, line)

    def line(self, number, line):
        if found := cells.heads(line):
            self.cols = found
            self.unnumbered()
            if "Event" not in line:
                return
        self.back = self.back or bool(worked.STARTS.match(line))
        if self.back:
            self.worked(number, line)
        elif self.numbered and (said := LISTED.match(line)) and (said["place"] or said["reg_no"]):
            _, place, _ = cells.place(said["place"] or "") or (None, None, 0)
            said = {k: v for k, v in said.groupdict().items() if v or k != "class_no"}
            self.rows.append(
                {**self.now, **said, "place": place, "place_raw": said["place"], "line": number, "sure": True}
            )
        elif said := self.heading(line):
            self.now = {**said, "class_key": number}
        elif count := ENTRIES.search(line):
            self.entries(int(count.group(1) or count.group(2)))
        elif NOISE.match(line.strip()):
            return
        elif got := self.cols and placing(line, self.cols):
            self.rows.append({**self.now, **got, "line": number})
        elif self.cols:
            self.unread.append((number, line.strip()))

    def heading(self, line):
        """The class a line names. One sheet prints a name above its number: the line kept as unread is the name."""
        said = heading(line, self.listed)
        if said and NOISE.match(said["class_name"]):
            above = self.unread[-1] if self.unread else (0, "")
            return {**said, "class_name": self.unread.pop()[1]} if above[0] > self.last() else None
        return said

    def worked(self, number, line):
        """The cattle and timed classes at the back, read their own way to the end of the sheet."""
        if name := worked.heading(line):
            self.now = {"class_no": None, "class_name": name, "class_key": number}
        elif got := worked.rows(line, self.now):
            self.rows += [{**row, "line": number} for row in got]

    def unnumbered(self):
        """A lone line right above the headings is a class without a number."""
        if self.unread and self.unread[-1][0] > max(self.last(), self.now["class_key"]):
            number, name = self.unread[-1]
            if not re.search(r"\s{2,}", name):
                self.unread.pop()
                self.now = {"class_no": None, "class_name": name, "class_key": number}

    def last(self):
        return self.rows[-1]["line"] if self.rows else 0

    def entries(self, n):
        for row in self.rows:
            if row["class_key"] == self.now["class_key"]:
                row["entries"] = n


def read(text):
    """(rows, unread lines) of a whole sheet."""
    sheet = Sheet(text)
    return fix.whole([clean(row) for row in sheet.rows]), sheet.unread


def clean(row):
    """Registration numbers one way (Q-96435), names without doubled spaces."""
    out = {k: re.sub(r"\s+", " ", v).strip(" .") or None if isinstance(v, str) else v for k, v in row.items()}
    for who in fix.PERSON:
        if out.get(who):
            out[who], number = cells.person(out[who])
            out["reg_no"] = out.get("reg_no") or number
    if out.get("reg_no"):
        out["reg_no"] = cells.reg_no(out["reg_no"])
    return out
