#!/usr/bin/env python3
"""Which screens does this branch change? Worked out from the code, so nobody has to say it, or can leave one out.
A screen is changed when anything it uses changed: a page, component, style, picture, plain code, a list of words, or a
database function or table its code asks for by name. Comments don't count. Some things count once, for the shortest
address they touch: a part, style or code that more than SHARED screens use, a frame many screens share (a layout, the
front door proxy.ts), and a frame that was taken away. A changed address in the moved-screens list counts for the
screen it opens. The crash and loading screens only show up in a crash or for a moment, so the screen under them is
pictured instead. Not seen from here: a setting changed on the admin panel, a screen that was taken away, and a
database function that only another database function asks for. Used by saas_screens.py (the gate) and by the phone and
laptop jobs, which take a picture of each one.
Usage: python3 scripts/playbook/changed_screens.py [--base origin/main]   prints a JSON list of addresses"""

import argparse
import json
import re
import sys
from collections import Counter, defaultdict
from functools import cache
from pathlib import Path

from proof_check import git, merge_base, names
from web_files import CODE_EXT, IMPORT, ROOT, WEB, app_code, read, rel, resolve

PICTURES = ("web/tests/e2e/screens/", "web/tests/fixtures/screens/")
DRAWN = (".tsx", ".css")
NOT_A_SCREEN = re.compile(r"/(?:api|opengraph-image|icon)(?:/|$)")
PLAIN = (".ts", ".mjs", ".js", ".cjs", ".json")
MIGRATIONS = "web/supabase/migrations/"
MADE = re.compile(  # a database part made, changed, taken away, or opened or closed to somebody
    r"\b(?:function|table|view|(?:policy|trigger)\s[^;]*?\son|(?:grant|revoke)\s[^;]*?\son)\s+"
    r"(?:(?:function|table)\s+)?(?:if\s+(?:not\s+)?exists\s+)?(?:only\s+)?(?:horsegpt\.)?(\w+)(?![\w.])", re.I)
ROWS = re.compile(r"\b(?:insert\s+into|update|delete\s+from)\s+(?:only\s+)?horsegpt\.(\w+)", re.I)
BODY = re.compile(r"\bas\s+(\$\w*\$).*?\1", re.I | re.S)  # what a function does later, not what this file does
FRAMES = ("layout", "template", "loading", "error", "global-error")
NOT_FOUND = "/not-found"
SHARED = 10  # screens
FRONT_DOOR = "web/proxy.ts"
MOVED = "web/src/core/config/moved-screens.ts"
# An app's own files.
OWN = re.compile(r"web/src/apps/[^/]+/(manifest\.json|words\.\w+\.json|es-ui(?:\.json|/.*\.json))")
JOINED = "web/src/core/registry/generated/"
FEEDS = {  # which joined lists each part of an app's own files goes into; the front door reads what is open
    "menu": (JOINED + "menu.ts", JOINED + "words.ts"),
    "titles": (JOINED + "menu.ts",),
    "menuGroups": (JOINED + "menu.ts",),
    "adminPillars": (JOINED + "admin-menu.ts",),
    "admin": (JOINED + "admin-menu.ts", JOINED + "admin-paths.ts"),
    "navWords": (JOINED + "words.ts",),
    "words": (JOINED + "words.ts",),
    "es-ui": ("web/src/core/i18n/es-ui.json",),
    "settings": (JOINED + "policy.ts",),
    "switches": (JOINED + "policy.ts",),
    "open": (FRONT_DOOR,),
    "crons": (FRONT_DOOR,),
    "movedScreens": (MOVED,),
    "app": ("web/src/features/catalog.ts",),
}
NO_SCREEN = {"id", "routeGuards", "tables", "download", "deadEndsWired"}  # read by the checks only
COMMENT = re.compile(r"^(?:\+\+\+|---) .*$|/\*.*?\*/|^[+-]\s*(?://|\*|/\*|--).*$", re.M)
CODE_LINE = re.compile(r"^[+-]\s*\S", re.M)
DOORS = ("index.ts", "server.ts")
NAMED = re.compile(r"""\b(?:import|export)\s+(?:type\s+)?(?:[\w$]+\s*,\s*)?\{([^}]*)\}\s*from\s*["']([^"']+)["']""")


def address(page: Path) -> str:
    """The address a page file answers, with [slug] where an id goes."""
    parts = [p for p in page.parent.relative_to(WEB / "app").parts if not p.startswith(("(", "@"))]
    return "/" + "/".join(parts)


@cache
def door_names(door: Path) -> dict[str, Path]:
    """Which file each name behind an app's door comes from."""
    out = {}
    for inside, spec in NAMED.findall(read(door)):
        if home := resolve(spec, door):
            out |= {part.split(" as ")[-1].replace("type ", "").strip(): home for part in inside.split(",")}
    return out


@cache
def uses(file: Path) -> frozenset[Path]:
    """The files one file draws from. Through a door only the parts it names, not everything the app has; a door that
    is opened in a form that names nothing (import * as, a dynamic import) counts whole."""
    text = read(file)
    if file.suffix == ".css":
        return frozenset(p for s in re.findall(r"""@import\s+["']([^"']+)["']""", text) if (p := resolve(s, file)))
    out, named = set(), Counter(spec for _, spec in NAMED.findall(text))
    for spec, times in Counter(IMPORT.findall(text)).items():
        target = resolve(spec, file)
        if target and not (target.name in DOORS and door_names(target) and named[spec] == times):
            out.add(target)
    for inside, spec in NAMED.findall(text):
        door = resolve(spec, file)
        if door and door.name in DOORS and door_names(door):
            wanted = [part.split(" as ")[0].replace("type ", "").strip() for part in inside.split(",")]
            out |= {door_names(door).get(w, door) for w in wanted if w}
    return frozenset(out)


def reach(start: Path) -> set[Path]:
    seen, todo = {start}, [start]
    while todo:
        for q in uses(todo.pop()) - seen:
            seen.add(q)
            todo.append(q)
    return seen


def lines(base: str, file: str) -> str:
    """The changed lines of one file, comments left out."""
    return COMMENT.sub("", git("diff", "--no-renames", "--unified=0", f"{base}...HEAD", "--", file).stdout)


def in_database(sql: str) -> set[str]:
    """The functions and tables a migration changes, or changes rows of."""
    text = re.sub(r"^[+-]", "", sql, flags=re.M).replace('"', "")
    return {*MADE.findall(text), *ROWS.findall(BODY.sub("", text))}


def asked_for(changed: set[str], base: str) -> set[str]:
    """The code that asks the database for a function or table this branch changes."""
    held = {n for f in changed if f.startswith(MIGRATIONS) for n in in_database(lines(base, f))}
    if not held:
        return set()
    names_it = re.compile(rf"""["'`](?:{'|'.join(sorted(held))})["'`]""")
    return {rel(p) for p in app_code() if p.name != "manifest.ts" and names_it.search(read(p))}


def fed(changed: set[str], base: str) -> tuple[set[str], set[str]]:
    """The joined lists that a change to an app's own files changes, and the addresses it moves."""
    lists, moved = set(), set()
    for file in changed:
        if not (own := OWN.fullmatch(file)):
            continue
        if own[1] != "manifest.json":
            lists |= set(FEEDS[own[1][:5]])
            continue
        old, new = (json.loads(git("show", f"{at}:{file}").stdout or "{}") for at in (merge_base(base, "HEAD"), "HEAD"))
        for part in {k for k in {*old, *new} if old.get(k) != new.get(k)} - NO_SCREEN:
            lists |= set(FEEDS[part])
        was, now = (m.get("movedScreens", {}).items() for m in (old, new))
        moved |= {a for pair in set(was) ^ set(now) for a in pair}
    return lists, moved


def draws(changed: set[str], base: str) -> set[str]:
    """The changed files that can change what a screen shows."""
    ours = {f for f in changed if f.startswith("web/") and not f.startswith("web/tests/")}
    out = {f for f in ours if f.endswith(DRAWN) or "/app/" in f and Path(f).stem == "page"}
    plain = {f for f in ours - out if f.endswith(PLAIN) and CODE_LINE.search(lines(base, f))}
    plain |= asked_for(changed, base) - out
    pictures = [f.removeprefix("web/public") for f in ours if f.startswith("web/public/")]
    return out | {rel(p) for p in app_code() if pictures and any(x in read(p) for x in pictures)} | plain


def app_files() -> tuple[list[Path], list[Path]]:
    """Every file under web/app, and the ones that are screens."""
    code = [p.resolve() for p in app_code() if p.suffix in CODE_EXT and WEB / "app" in p.parents]
    return code, [p for p in code if p.stem == "page" and not NOT_A_SCREEN.search(address(p))]


def all_screens() -> set[str]:
    return {address(p) for p in app_files()[1]}


def order(a: str) -> tuple:
    return "[" in a, len(a), a


def shortest(pages: list[Path], folder: Path) -> list[str]:
    under = (address(p) for p in pages if folder == p.parent or folder in p.parents)
    return sorted(under, key=order)[:1]


def screens(changed: set[str], base: str) -> dict[str, list[str]]:
    """Each changed screen's address, and the changed files that touch it."""
    lists, moved = fed(changed, base)
    changed = changed | lists
    drawn = draws(changed, base) | (lists - {FRONT_DOOR, MOVED})
    out: dict[str, set[str]] = defaultdict(set)
    if not drawn | ({FRONT_DOOR, MOVED} & changed):
        return {}
    code, pages = app_files()
    touched = {page: {rel(f) for f in reach(page)} & drawn for page in pages}
    for f in drawn:  # what many screens share counts like a frame: the shortest address, once
        if len(users := [p for p in pages if f in touched[p]]) > SHARED:
            for page in users:
                touched[page].discard(f)
            out[min(map(address, users), key=order)].add(f)
    for page in pages:
        out[address(page)] |= touched[page]
    for frame in (p for p in code if p.stem in (*FRAMES, "not-found")):
        where = [NOT_FOUND] if frame.stem == "not-found" else shortest(pages, frame.parent)
        for a in where:
            out[a] |= {rel(f) for f in reach(frame)} & drawn
    for gone in (f for f in drawn if Path(f).stem in FRAMES and not (ROOT / f).exists()):
        for a in shortest(pages, ROOT / Path(gone).parent):
            out[a].add(gone)
    if FRONT_DOOR in changed:
        out[shortest(pages, WEB / "app")[0]].add(FRONT_DOOR)
    if MOVED in changed:
        for a in {address(p) for p in pages} & ({*re.findall(r"""["'](/[^"']*)["']""", lines(base, MOVED))} | moved):
            out[a].add(MOVED)
    return {a: sorted(f) for a, f in sorted(out.items()) if f}


def sample_screens(changed: set[str]) -> set[str]:
    """A change to the picture taking itself takes a picture of every screen that has a sample, so it proves itself."""
    if not any(f.startswith(PICTURES) or f.endswith(Path(__file__).name) for f in changed):
        return set()
    return {a for f in sorted((WEB / "tests/fixtures/screens").glob("*.json")) for a in json.loads(read(f))}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="origin/main")
    base = ap.parse_args().base
    changed = names(f"{base}...HEAD")
    if changed is None:
        sys.exit("changed screens: git can't compare with the base branch; fetch it with full history")
    print(json.dumps(sorted(set(screens(changed, base)) | sample_screens(changed))))
    return 0


if __name__ == "__main__":
    sys.exit(main())
