"""Which changes a script can tell are only words or pictures. Used by confidence_gate.py and GitHub's gate.
Only those may go live by the score. One line of code can switch off an age limit without naming it, so any other change
counts as touching who sees what, and a person decides. The answer for "can't tell" is always no.
This is a list of what may go, never of what may not. The owner may widen it: SCREENS, PLAIN_TAGS and PICTURES.
  A picture in web/public.
  Words in a paragraph, heading or list on one of the SCREENS, that no button, link or other part is around, with the
  same numbers, the same looks, and no word on either side about anything A_PERSONS names."""

import re
from collections import Counter
from pathlib import Path

from pieces import PROOF, git

PICTURES = (".png", ".jpg", ".jpeg", ".webp", ".avif", ".woff2")  # not .svg: it can hold a script
SCREENS = tuple(f"web/app/(app)/{s}/page.tsx" for s in (
    "learn/glossary", "learn/patterns", "learn/patterns/[id]", "learn/videos", "learn/videos/[id]", "news"))
PLAIN_TAGS = r"(?:p|h[1-6]|li|dt|dd|figcaption|blockquote)"
AROUND = {"p", "h1", "h2", "h3", "h4", "h5", "h6", "li", "dt", "dd", "figcaption", "blockquote", "ul", "ol", "dl",
          "figure", "div", "section", "article", "main", "header", "footer"}  # what may be around the words
# After a closing tag it may be code, as in <A/> : mine ? <B/>, and right after a letter or a quote <p> is no tag.
OPENING = rf"(?<![\w$.)\]'\"`])<{PLAIN_TAGS}(?:\s+className=(?:\"[^\"]*\"|\{{[^{{}}]*\}}))?>"
SAID = re.compile(rf"({OPENING})(?!\s*[:?,.)])((?:[^<>{{}}()\[\];=&|`$\\\"']|(?<=\w)'(?=\w))*)(?=[<{{])")
TAG = re.compile(r"<(/?)([A-Za-z][\w.:-]*)")
TAPPED = re.compile(rf"<(?:{'|'.join(sorted(AROUND))})\b[^<>]*\s(?:on[A-Z]\w*|role|\{{\.\.\.)")
APOSTROPHE = re.compile(r"&(?:apos|rsquo|lsquo|#39);")
MARK = re.compile(r"&(?:quot|ldquo|rdquo|nbsp|mdash|ndash|hellip);")
A_PERSONS = re.compile(
    r"\b(?:pric|pay|paid|cost|fees?\b|free|dollar|cents?\b|refund|charg|sell|sale|sold|buy|earn|commission|money|wallet|"
    r"cards?\b|plans?\b|trial|kid|child|teen|young|adult|parent|minor|guardian|ages?\b|years?\b|birth|privat|public|"
    r"shar|sees?\b|seen\b|visib|hid|only\b|every|any(?:one|body)|follow|block|locat|data\b|delet|remov|personal|sign|"
    r"log|password|account|codes?\b|verif|phone|email|law|legal|terms\b|agree|consent|allow|safe|emergenc|dos(?:e|ing)|"
    r"help|danger|warn|stop|hurt|injur|sick|health|ill(?:ness)?\b|colic|lame|poison|toxic|vet|medic|drug|vaccin|"
    r"coggins|positive|negative|nots?\b|never|no\b|none|nobody|cannot|without|must|always)|n['’]t\b", re.I)


def wrapped(text: str, at: int) -> bool:
    """Whether a button, a link or any part that isn't on the AROUND list may still be open at this place."""
    before = Counter((m[2], m[1]) for m in TAG.finditer(text, 0, at))
    after = {m[2] for m in TAG.finditer(text, at) if m[1]}
    return any(not closing and name not in AROUND and name in after and count > before[name, "/"]
               for (name, closing), count in list(before.items()))


def read(text: str) -> tuple[str, list[str]]:
    """A screen's file without the words that may change, and those words. What is left is everything else it is."""
    said: list[str] = []
    text = MARK.sub(" ", APOSTROPHE.sub("’", text))

    def numbers(m: re.Match) -> str:
        if wrapped(text, m.start()):
            return m[0]
        said.append(" ".join(m[2].split()))
        return m[1] + "".join(re.findall(r"\d+", m[2]))

    return SAID.sub(numbers, text), said


def only_words(before: str, after: str) -> bool:
    if any("dangerouslySetInnerHTML" in t or TAPPED.search(t) for t in (before, after)):
        return False
    (rest, said), (rest_now, says_now) = read(before), read(after)
    old, new = Counter(said), Counter(says_now)
    return rest == rest_now and not any(A_PERSONS.search(w) for w in [*(old - new), *(new - old)])


def cant_tell(where: Path, base: str, head: str) -> str:
    """The first file that isn't surely only words or pictures, or nothing when all of them are."""
    start = git(where, "merge-base", base, head).strip()
    rows = git(where, "diff", "--raw", "-z", "--no-renames", "--abbrev=40", start, head).split("\0")
    for about, name in zip(rows[0::2], rows[1::2], strict=False):  # -z ends with a NUL
        was, now, _, _, how = about.lstrip(":").split(" ")
        if name.startswith(PROOF):
            continue
        plain_file = now == "100644" and was in ("100644", "000000")
        if plain_file and name.startswith("web/public/") and name.lower().endswith(PICTURES):
            continue
        if not (plain_file and how == "M" and name in SCREENS):
            return name
        if not only_words(*(git(where, "show", f"{c}:{name}") for c in (start, head))):
            return name
    return ""
