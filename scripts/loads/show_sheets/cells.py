"""Cut one printed line of a results sheet into its columns, by where each column's heading stands above it."""

import re

HEADS = (
    ("horse", r"HORSE'?S? NAME(?: IN FULL)?|HORSE NAME|HORSE(?! *REG)(?=\s{2,}RIDER)"),
    ("reg_no", r"HORSE REGO|REGO #|HORSE(?=\s{2,}OWNER)"),
    ("owner", r"OWNER'?S? NAME|OWNER"),
    ("rider", r"RIDER/HANDLER|RIDER|EXHIBITOR"),
)
REG = re.compile(r"^(?:Q|A[X\d]?|PC|BR?|BT|X)-?\d{3,}$|^PR-?\d+$|^\d{6,7}$")
PLACE = re.compile(
    r"^\s*((?:Eq\.?|=)?\s*(\d{1,3})(?:st|nd|rd|th|rh|=)?|CH|RES|Champ(?: CH)?|Reserve(?: RCH)?)(?=\s|$)", re.IGNORECASE
)
NEAR = 6


def heads(line):
    """The heading line's columns as (name, start), left to right; empty when the line isn't a heading."""
    found = {name: m.start() for name, words in HEADS if (m := re.search(words, line, re.IGNORECASE))}
    return sorted(found.items(), key=lambda c: c[1]) if {"horse", "owner", "rider"} <= found.keys() else []


def cut(line):
    """The line's cells as (start, text): two spaces or more part them."""
    return [(m.start(), m.group()) for m in re.finditer(r"\S+(?: \S+)*", line)]


def place(line):
    """(words, number, where they end) of the place a line starts with; None when it starts with something else."""
    said = PLACE.match(line)
    return (said.group(1), said.group(2) and int(said.group(2)), said.end()) if said else None


def reg_no(text):
    """A registration number the registry's way: Q77076 is Q-77076, A19904 is A1-9904."""
    text = text.replace(" ", "")
    text = re.sub(r"^A([123])(?=\d{4,}$)", r"A\1-", text)
    return re.sub(r"^([A-Z]+)(?=\d{4,}$)", r"\1-", text)


def person(text):
    """A person's name without the number that ran into it, and the number when it can be a registration."""
    said = re.match(r"^((?:[A-Z]{1,2}\d?-)?\d+) (?=[A-Z])", text)
    if not said:
        return text, None
    return text[said.end() :], said.group(1) if REG.match(said.group(1)) or len(said.group(1)) > 4 else None


def columns(line, cols):
    """The line's words under each heading. Two columns that ran together are cut where the next heading starts."""
    got = {}
    for start, text in cut(line):
        name, at = min(cols, key=lambda c: abs(c[1] - start))
        if REG.match(text.replace(" ", "")):
            name = "reg_no"
        after = next(((n, a) for n, a in cols if a > max(at, start + 1) and n != "reg_no"), None)
        if after and name != "reg_no" and start + len(text) > after[1] + NEAR and not under(line, after[1]):
            cut_at = after[1] - start
            got[after[0]], text = text[cut_at:].strip(), text[:cut_at].strip()
        got[name] = f"{got[name]} {text}" if name in got else text
    return got


def under(line, at):
    """True when a cell of its own starts under a heading."""
    return any(abs(start - at) <= NEAR for start, _ in cut(line))
