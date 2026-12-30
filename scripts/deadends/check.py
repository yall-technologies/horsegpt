"""No-dead-ends ratchet (Kinnon, Dec 19: "nothing is a dead end", everything wired to a screen, a caller or a schedule).
Finds every dead end (see scan_code.py and scan_db.py) and compares with .blueprint/dead-ends.yaml:
  - a dead end that is not on the list fails the check (new code must be wired before it merges);
  - a listed dead end that is now wired also fails, until its line is removed (the list can only shrink).
Entry points reached from outside the app (emails, webhooks, the offline worker) are listed under external,
each with why.
An app that wires one of the listed dead ends may name it in its own web/src/apps/<app>/manifest.json (deadEndsWired:
["<kind>: <item>"]) instead of taking the line out here; it then has to be wired, and the ceiling is one lower.
Taking it out of the manifest again puts the dead end back, so that counts as growth like a new line here.
Usage: python3 scripts/deadends/check.py            check
       python3 scripts/deadends/check.py --list     print every dead end, one per line (kind<TAB>item)
       python3 scripts/deadends/check.py --write    rewrite the known list from today's scan (baseline only; a PR
                                                    that grows the list is refused by the playbook)"""

import re
import subprocess
import sys
from datetime import datetime, UTC

import scan_code
import scan_db
from app_lists import manifests, manifests_at
from files import ROOT, WEB

LEDGER = ROOT / ".blueprint" / "dead-ends.yaml"
ITEM = re.compile(r'^\s+- "([^"]+)"\s*$')
KIND = re.compile(r"^  ([a-z-]+):\s*(?:\[\])?\s*$")
EXTERNAL = re.compile(r'^  - \{ entry: "([^"]+)", why: "([^"]+)" \}\s*$')
HEADER = """# No-dead-ends ratchet. Read by scripts/deadends/check.py (run by scripts/gate.sh and web-ci).
# known: every dead end on main when the ratchet started. Each line is wiring work still owed. The list can only
# shrink: remove a line in the same PR that wires it. Adding a line needs Kinnon's yes (playbook rule DE-2).
# external: entry points reached from outside the app, each with why. Not dead ends.
"""


def load(text: str | None = None) -> tuple[int, dict[str, set[str]], dict[str, str]]:
    known: dict[str, set[str]] = {}
    external: dict[str, str] = {}
    ceiling, section, kind = 0, "", ""
    if text is None:
        text = LEDGER.read_text() if LEDGER.exists() else ""
    for line in text.splitlines():
        if line.startswith("ceiling:"):
            ceiling = int(line.split(":")[1])
        elif line in ("known:", "external:"):
            section = line[:-1]
        elif section == "external" and (m := EXTERNAL.match(line)):
            external[m[1]] = m[2]
        elif section == "known" and (m := KIND.match(line)):
            kind = m[1]
            known.setdefault(kind, set())
        elif section == "known" and (m := ITEM.match(line)):
            known[kind].add(m[1])
    return ceiling, known, external


def scan(external: dict[str, str]) -> dict[str, list[str]]:
    found = scan_code.scan(set(external))
    found.update(scan_db.scan())
    return {k: sorted(set(v)) for k, v in found.items()}


def write(found: dict[str, list[str]], external: dict[str, str]) -> None:
    total = sum(map(len, found.values()))
    lines = [HEADER.rstrip(), f'generated: "{datetime.now(UTC):%Y-%m-%d %H:%M} UTC"', f"ceiling: {total}", "external:"]
    lines += [f'  - {{ entry: "{e}", why: "{w}" }}' for e, w in sorted(external.items())]
    lines.append("known:")
    for kind, items in sorted(found.items()):
        lines.append(f"  {kind}:" + (" []" if not items else ""))
        lines += [f'    - "{i}"' for i in items]
    LEDGER.write_text("\n".join(lines) + "\n")
    print(f"wrote {LEDGER.relative_to(ROOT)}: {total} dead ends")


def wired(known: dict[str, set[str]], apps: dict[str, dict]) -> tuple[int, list[str]]:
    """Takes what the apps say they wired off the known list. How many, and the names that were never on it."""
    count, wrong = 0, []
    for app, manifest in apps.items():
        for line in manifest.get("deadEndsWired", []):
            kind, _, item = line.partition(": ")
            if item in known.get(kind, set()):
                known[kind].discard(item)
                count += 1
            else:
                wrong.append(f"src/apps/{app}: {line}")
    return count, wrong


def growth(base: str, ceiling: int, known: dict[str, set[str]], external: dict[str, str]) -> list[str]:
    """DE-2: compared with the base branch, the ledger may only shrink (no new known or external line, no higher
    ceiling), counted on both sides without what the apps say they wired. A growth needs the owner's yes: the line
    growth_approval: <link> in the same PR."""
    run = subprocess.run(["git", "show", f"{base}:.blueprint/dead-ends.yaml"], cwd=ROOT, capture_output=True, text=True)
    if run.returncode != 0:
        return []
    old_ceiling, old_known, old_external = load(run.stdout)
    old_ceiling -= wired(old_known, manifests_at(base) or {})[0]
    approved = re.search(r"^growth_approval: .*cmsg_[A-Za-z0-9]{20,}.*$", LEDGER.read_text(), re.M)
    if approved and approved[0] not in run.stdout:
        return []
    out = [f"{k}: {i} was added to the ledger"
           for k, items in known.items() for i in sorted(items - old_known.get(k, set()))]
    out += [f"external {e} was added to the ledger" for e in sorted(set(external) - set(old_external))]
    if ceiling > old_ceiling:
        out.append(f"ceiling went up from {old_ceiling} to {ceiling}")
    return out


def main() -> int:
    ceiling, known, external = load()
    base = sys.argv[sys.argv.index("--base") + 1] if "--base" in sys.argv else "origin/main"
    done, wrong = (0, []) if "--write" in sys.argv else wired(known, manifests(WEB))
    ceiling -= done
    grew = [] if "--write" in sys.argv else growth(base, ceiling, known, external)
    for g in grew:
        print(f"LEDGER GREW (DE-2, needs the owner's yes as growth_approval: <link>): {g}")
    found = scan(external)
    for w in wrong:
        print(f"deadEndsWired names something that isn't on the known list: {w}")
    if "--write" in sys.argv:
        write(found, external)
        return 0
    if "--list" in sys.argv:
        for kind, items in found.items():
            for i in items:
                print(f"{kind}\t{i}")
    new, fixed = [], []
    for kind in sorted(set(found) | set(known)):
        now, before = set(found.get(kind, [])), known.get(kind, set())
        new += [f"{kind}: {i}" for i in sorted(now - before)]
        fixed += [f"{kind}: {i}" for i in sorted(before - now)]
    total = sum(map(len, found.values()))
    for kind, items in found.items():
        print(f"{kind}: {len(items)}")
    for n in new:
        print(f"NEW DEAD END (wire it to a screen, caller or schedule before merging): {n}")
    for f in fixed:
        print(f"WIRED, remove its line from .blueprint/dead-ends.yaml: {f}")
    print(f"dead ends: {total} (ceiling {ceiling}, can only go down)")
    if new or fixed or grew or wrong or total > ceiling:
        return 1
    if total < ceiling:
        print(f"Lower ceiling in .blueprint/dead-ends.yaml to {total}.")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
