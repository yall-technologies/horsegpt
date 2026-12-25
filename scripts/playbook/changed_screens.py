#!/usr/bin/env python3
"""Which screens does this branch change? Worked out from the code, so nobody has to say it, or can leave one out.
A screen is changed when its own page file changed, or a component or style it draws did. A change to a frame that every
screen shares (a layout) counts once, for the shortest address under it. Used by saas_screens.py (the gate) and by the
phone and laptop jobs, which take a picture of each one.
Usage: python3 scripts/playbook/changed_screens.py [--base origin/main]   prints a JSON list of addresses"""

import argparse
import json
import re
import sys
from functools import cache
from pathlib import Path

from proof_check import names

sys.path.append(str(Path(__file__).resolve().parents[1] / "deadends"))
from files import CODE_EXT, WEB, app_code, imports_of, read, rel, resolve  # noqa: E402

PICTURES = ("web/tests/e2e/screens/", "web/tests/fixtures/screens/")
DRAWN = (".tsx", ".css")
NOT_A_SCREEN = re.compile(r"/(?:api|opengraph-image|icon)(?:/|$)")
FRAMES = ("layout", "template", "loading", "error")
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
    """The files one file draws from. Through a door only the parts it names, not everything the app has."""
    text = read(file)
    out = set(imports_of(file, text))
    for door in [p for p in out if p.name in DOORS and door_names(p)]:
        out.discard(door)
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


def styles(files: set[Path]) -> set[Path]:
    found = {(f.parent / s).resolve() for f in files for s in re.findall(r'["\'](\.[^"\']+\.css)["\']', read(f))}
    return {s for s in found if s.exists()}


def app_files() -> tuple[list[Path], list[Path]]:
    """Every file under web/app, and the ones that are screens."""
    code = [p.resolve() for p in app_code() if p.suffix in CODE_EXT and WEB / "app" in p.parents]
    return code, [p for p in code if p.stem == "page" and not NOT_A_SCREEN.search(address(p))]


def all_screens() -> set[str]:
    return {address(p) for p in app_files()[1]}


def screens(changed: set[str]) -> dict[str, list[str]]:
    """Each changed screen's address, and the changed files that touch it."""
    drawn = {f for f in changed if f.startswith("web/") and f.endswith(DRAWN)}
    if not drawn:
        return {}
    out: dict[str, set[str]] = {}
    code, pages = app_files()
    for page in pages:
        files = reach(page)
        if hit := {rel(f) for f in files | styles(files)} & drawn:
            out.setdefault(address(page), set()).update(hit)
    for frame in (p for p in code if p.stem in FRAMES):
        files = reach(frame)
        under = sorted((address(p) for p in pages if frame.parent in p.parents), key=lambda a: ("[" in a, len(a), a))
        if under and (hit := {rel(f) for f in files | styles(files)} & drawn):
            out.setdefault(under[0], set()).update(hit)
    return {a: sorted(f) for a, f in sorted(out.items())}


def sample_screens(changed: set[str]) -> set[str]:
    """A change to the picture taking itself takes a picture of every screen that has a sample, so it proves itself."""
    if not any(f.startswith(PICTURES) or f.endswith(Path(__file__).name) for f in changed):
        return set()
    return {a for f in sorted((WEB / "tests/fixtures/screens").glob("*.json")) for a in json.loads(read(f))}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="origin/main")
    changed = names(f"{ap.parse_args().base}...HEAD")
    if changed is None:
        sys.exit("changed screens: git can't compare with the base branch; fetch it with full history")
    print(json.dumps(sorted(set(screens(changed)) | sample_screens(changed))))
    return 0


if __name__ == "__main__":
    sys.exit(main())
