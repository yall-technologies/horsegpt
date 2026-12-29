"""How build_laws.py and adapters.py read a script file, so that a note, an odd quote or a split word can't hide
anything and nothing is counted twice. Every place handed out is a place in the file as it was saved."""

import re
import sys
from collections.abc import Iterator
from functools import lru_cache

# strings are matched first, so "https://..." is not taken for a comment
JS_PARTS = re.compile(r"'(?:[^'\\\n]|\\.)*'|\"(?:[^\"\\\n]|\\.)*\"|`(?:[^`\\]|\\.)*`|//[^\n]*|/\*.*?\*/", re.DOTALL)
# \x73 is the letter s, and "https://api." + "stripe.com" is one address
SPLIT = re.compile(r"""\\(?:x([0-9a-fA-F]{2})|u\{?([0-9a-fA-F]{4,6})\}?)|['"`]\s*\+\s*['"`]""")


def blank(text: str) -> str:
    return re.sub(r"[^\n]", " ", text)  # as long as before, so every place stays right


def without_js_notes(text: str, words: bool = True) -> str:
    """The notes go. With words=False what is inside the quotes goes too."""
    def part(m: re.Match) -> str:
        if m[0][0] == "/":
            return blank(m[0])
        return m[0] if words else m[0][0] + blank(m[0][1:-1]) + m[0][0]
    return JS_PARTS.sub(part, text)


def joined(text: str) -> tuple[str, list[tuple[int, int]]]:
    """The text with its split words put together, and where each piece of it began: (place here, place in the text)."""
    out, pieces, here, last = [], [(0, 0)], 0, 0
    for m in SPLIT.finditer(text):
        letter = chr(min(int(m[1] or m[2], 16), sys.maxunicode)) if m[1] or m[2] else ""
        out += [text[last:m.start()], letter]
        here += m.start() - last
        pieces += [(here, m.start())] if letter else []
        here, last = here + len(letter), m.end()
        pieces.append((here, last))
    return "".join([*out, text[last:]]), pieces


@lru_cache(maxsize=1)  # many patterns look at one file after another
def readings(text: str) -> tuple:
    return tuple(joined(t) for t in (without_js_notes(text), text))


def in_note(text: str, place: int, mark: str = "//") -> bool:
    before = text[text.rfind("\n", 0, place) + 1:place]
    return bool(re.search(rf"(?<!:){mark}", before)) or before.lstrip().startswith("*")


def twice(pattern: re.Pattern, text: str, group: str | int = 0) -> Iterator[tuple[int, re.Match]]:
    """Every match and its place in the file. It reads without the notes, then again with them, so that an odd quote or
    slash can't hide a case. A case both readings see has one place, so it is given once."""
    seen = set()
    for with_notes, (whole, pieces) in enumerate(readings(text)):
        i = 0
        for m in pattern.finditer(whole):
            while i + 1 < len(pieces) and pieces[i + 1][0] <= m.start(group):
                i += 1
            place = pieces[i][1] + m.start(group) - pieces[i][0]
            if place in seen or (with_notes and in_note(text, place)):
                continue
            seen.add(place)
            yield place, m
