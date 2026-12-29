"""Which changes a script can tell are only words or pictures. Used by confidence_gate.py and GitHub's gate.
Only those may go live by the score. One line of code can switch off an age limit without naming it, so any other change
counts as touching who sees what, and a person decides. The answer for "can't tell" is always no."""

import html
import re
from pathlib import Path

from pieces import PROOF, git

PICTURES = (".png", ".jpg", ".jpeg", ".webp", ".avif", ".woff2")  # not .svg: it can hold a script
TAG = r"</?[A-Za-z][\w.:-]*(?:\s+[\w:-]+(?:=\"[^\"]*\"|=\{[^{}]*\})?)*\s*/?>"
CODE_MARKS = r"<>{}()\[\];=&|`$\\"
SAID = re.compile(rf"({TAG})([^{CODE_MARKS}]*)(?=[<{{])")  # words between a tag and the next tag or value
READ_OUT = re.compile(r"(?<=\s)(aria-label|alt|placeholder)=\"[^\"{}<>]*\"")
LOOK = re.compile(r"(?<=\s)className=\"([^\"{}<>]*)\"")
HIDES = re.compile(r"hidden|sr-only|invisible|opacity|pointer-events|collapse|\bh-0\b|\bw-0\b")


def bones(text: str) -> str:
    """A screen's file without the words people read and the names of its looks. What is left is what it does."""
    text = re.sub(r"&(?:[a-z]+|#\d+);", lambda m: html.unescape(m[0]), text)
    text = LOOK.sub(lambda m: m[0] if HIDES.search(m[1]) else "className", text)
    return re.sub(r"\s+", " ", SAID.sub(r"\1", READ_OUT.sub(r"\1", text)))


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
        if not (plain_file and how == "M" and name.startswith("web/") and name.endswith(".tsx")):
            return name
        before, after = (git(where, "show", f"{c}:{name}") for c in (start, head))
        if "dangerouslySetInnerHTML" in before + after or bones(before) != bones(after):
            return name
    return ""
