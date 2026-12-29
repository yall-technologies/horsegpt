#!/usr/bin/env python3
"""App parts guard. "Download my data" and the horse merge read each app's part from a list, horsegpt_lockbox.app_parts.
A later database file that writes one of the four shared functions again would put them back to one long text and drop
the parts it doesn't know. This fails such a file and names each part, and the lines of it, that would be lost.

Usage: python3 scripts/app_parts_guard.py                    this checkout
       python3 scripts/app_parts_guard.py --try <file> ...   also as if these waiting files came last"""

from __future__ import annotations

import re
import sys
from pathlib import Path

MIGRATIONS = Path(__file__).resolve().parents[1] / "web" / "supabase" / "migrations"
LIST = "horsegpt_lockbox.app_parts"
SHARED = {
    "my_data_export": "export",
    "horse_merge_lines": "horse_lines",
    "horse_merge_move": "horse_move",
    "horse_merge_busy": "horse_busy",
}
# What one line of each kind of part looks like, by the name it gives.
PIECE = {
    "export": re.compile(r"^\s*(?:return jsonb_build_object\()?'(\w+)',", re.M),
    "horse_lines": re.compile(r"\bselect \d+, '([\w.]+)'", re.I),
    "horse_move": re.compile(r"\bwhen '([\w.]+)' then", re.I),
    "horse_busy": re.compile(r"\bselect '([\w.]+)' where", re.I),
}
COMMENT = re.compile(r"^\s*--.*$|\s--\s[^'\n]*$", re.M)
FUNCTION = re.compile(
    r'create\s+(?:or\s+replace\s+)?function\s+"?horsegpt"?\."?(\w+)"?\s*\(.*?\bas\s+(\$\w*\$)(.*?)\2', re.S | re.I
)
GONE = re.compile(r"\b(?:drop|alter)\s+function\b[^;]*;", re.I)
RENAMES = re.compile(r"\brename\s+to\b|\bset\s+schema\b", re.I)
MAKES_LIST = re.compile(r"create\s+table\s+(?:if\s+not\s+exists\s+)?" + re.escape(LIST), re.I)
ADDS_ROWS = re.compile(r"insert\s+into\s+" + re.escape(LIST) + r"\b.*?;", re.S | re.I)
ROW = re.compile(r"\(\s*'(export|horse_lines|horse_move|horse_busy)'\s*,\s*'(\w+)'\s*,\s*'(\w+)'")


def lost(kind: str, body: str, parts: dict[tuple[str, str], str], functions: dict[str, str]) -> list[str]:
    """Each part of this kind that the new text neither calls nor holds whole, with the names it would drop."""
    kept = set(PIECE[kind].findall(body))
    found = []
    for (part_kind, app), fn in parts.items():
        if part_kind != kind or re.search(rf"\b{fn}\s*\(", body):
            continue
        pieces = list(dict.fromkeys(PIECE[kind].findall(functions.get(fn, ""))))
        missing = [p for p in pieces if p not in kept]
        if missing or not pieces:
            found.append(f"{app} (horsegpt.{fn}: {', '.join(missing) or 'its lines were not found'})")
    return found


def problems(files: list[Path]) -> list[str]:
    found: list[str] = []
    functions: dict[str, str] = {}
    parts: dict[tuple[str, str], str] = {}
    listed = False
    for path in files:
        text = COMMENT.sub("", path.read_text())
        makes = bool(MAKES_LIST.search(text))
        for match in FUNCTION.finditer(text):
            name, body = match.group(1).lower(), match.group(3)
            functions[name] = body
            if name not in SHARED or not listed or LIST in body:
                continue
            gone = lost(SHARED[name], body, parts, functions)
            says = f"Lost: {'; '.join(gone)}" if gone else "Nothing is lost today, but the next app's part would be"
            found.append(f"{path.name} writes over horsegpt.{name}, which reads the list of app parts. {says}.")
        if listed:
            for match in GONE.finditer(FUNCTION.sub("", text)):
                named = match.group(0).lower().replace('"', "")
                if named.startswith("alter") and not RENAMES.search(named):
                    continue
                gone = [n for n in SHARED if re.search(rf"\bhorsegpt\.{n}\b", named)]
                found += [f"{path.name} drops or renames horsegpt.{n}." for n in gone]
        for block in ADDS_ROWS.findall(text):
            parts.update({(kind, app): fn for kind, app, fn in ROW.findall(block)})
        listed = listed or makes
    if not listed:
        found.append(f"no database file makes {LIST}, so nothing was checked")
    return found


def main(args: list[str]) -> int:
    files = sorted(MIGRATIONS.glob("*.sql"))
    if args[:1] == ["--try"]:
        files += [Path(a) for a in sorted(args[1:], key=lambda a: Path(a).name)]
    found = problems(files)
    print(f"app parts guard: {len(files)} database files, {len(found)} problem(s)")
    for item in found:
        print("-", item)
    if found:
        print("Put the app's own lines in functions of its own and add their rows to the list: see 20261226169980.")
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
