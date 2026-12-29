"""A file's words the way a person sees them, for saas_claims.py: tags dropped, every kind of space and dash made plain,
strings in braces opened, notes left out. A line end becomes LINE, so a place found can still be told by its line."""

import html
import re
import unicodedata

LINE = "\x0b"  # both count as a space in a pattern
BLOCK = "\x0c"  # where a paragraph, heading, label or list item starts or ends
NOTE = re.compile(r"<!--.*?-->|\{\s*/\*.*?\*/\s*\}", re.S)
CODE = re.compile(r"\\u\{?([0-9a-f]{4})\}?|\\x([0-9a-f]{2})", re.I)  # a letter written by its number
ODD_DASH = re.compile("[\u2010-\u2015\u2212]")
UNSEEN = re.compile("[\u00ad\u200b-\u200d\u2060\ufeff®™]")
# {" "} and {t("Yes")}
STRING = re.compile(r"\$?\{\s*(?:\w+\(\s*)?(?:\"([^\"{}]*)\"|'([^'{}]*)'|`([^`{}]*)`)\s*\)?\s*\}")
TAG = re.compile(r"</?([a-z][\w.:-]*)"  # quoted words and braces may hold a > of their own
                 r"(?:\"[^\"]*\"|'[^']*'|`[^`]*`|\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*+\}|[^<>\"'`{}])*+>", re.I)
INLINE = {"a", "abbr", "b", "big", "cite", "code", "em", "font", "i", "link", "mark", "q", "s", "small", "span",
          "strong", "sub", "sup", "u", "wbr"}
SPACES = re.compile(r"[^\S\x0b\x0c]+")


def ends(text: str) -> str:
    return LINE * text.count(LINE)


def tidy(text: str) -> str:
    """The same text with its tags, and with plain spaces, dashes and letters."""
    text = re.sub(r"\r\n?|\n", LINE, text.replace(LINE, " ").replace(BLOCK, " "))
    text = NOTE.sub(lambda m: " " + ends(m[0]), text)
    text = html.unescape(CODE.sub(lambda m: chr(int(m[1] or m[2], 16)), text)) if "&" in text or "\\" in text else text
    text = unicodedata.normalize("NFKC", ODD_DASH.sub("-", UNSEEN.sub("", text))).replace("\\n", " ")
    return SPACES.sub(" ", text.replace("\n", " "))


def opened(text: str) -> str:
    return STRING.sub(lambda m: f" {m[1] or m[2] or m[3] or ''} ", text)


def opened_spaces(text: str) -> str:
    """Only the braces that hold nothing but a space, so the code around them stays readable as code."""
    return SPACES.sub(" ", STRING.sub(lambda m: m[0] if (m[1] or m[2] or m[3] or "").strip() else " ", text))


def shown(tidied: str, between: str = "") -> str:
    """Only what is on the screen. between is what a tag inside a sentence leaves behind: nothing, or a space."""
    def left(m: re.Match) -> str:
        return (between if m[1].lower() in INLINE else BLOCK) + ends(m[0])

    return SPACES.sub(" ", opened(TAG.sub(left, tidied)))


def inside_tags(tidied: str) -> str:
    """What is written inside the tags, like a picture's alt words, each tag apart from the next."""
    out, at = [], 0
    for m in TAG.finditer(tidied):
        out.append(f"{ends(tidied[at:m.start()])} ; {m[0][1:-1]}")
        at = m.end()
    return opened("".join(out))


def line_of(text: str, at: int) -> int:
    return text.count(LINE, 0, at) + 1
