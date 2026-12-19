"""No-dead-ends ratchet (Kinnon, Dec 19: "nothing is a dead end", everything wired to a screen, a caller or a schedule).
Finds every dead end (see scan_code.py and scan_db.py) and compares with .blueprint/dead-ends.yaml:
  - a dead end that is not on the list fails the check (new code must be wired before it merges);
  - a listed dead end that is now wired also fails, until its line is removed (the list can only shrink).
Entry points reached from outside the app (emails, webhooks, the offline worker) are listed under external,
each with why.
Usage: python3 scripts/deadends/check.py            check
       python3 scripts/deadends/check.py --list     print every dead end, one per line (kind<TAB>item)
       python3 scripts/deadends/check.py --write    rewrite the known list from today's scan (baseline only; a PR
                                                    that grows the list is refused by the playbook)"""

import re
import sys
from datetime import datetime, UTC

import scan_code
import scan_db
from files import ROOT

LEDGER = ROOT / ".blueprint" / "dead-ends.yaml"
ITEM = re.compile(r'^\s+- "([^"]+)"\s*$')
KIND = re.compile(r"^  ([a-z-]+):\s*(?:\[\])?\s*$")
EXTERNAL = re.compile(r'^  - \{ entry: "([^"]+)", why: "([^"]+)" \}\s*$')
HEADER = """# No-dead-ends ratchet. Read by scripts/deadends/check.py (run by scripts/gate.sh and web-ci).
# known: every dead end on main when the ratchet started. Each line is wiring work still owed. The list can only
# shrink: remove a line in the same PR that wires it. Adding a line needs Kinnon's yes (playbook rule DE-2).
# external: entry points reached from outside the app, each with why. Not dead ends.
"""


def load() -> tuple[int, dict[str, set[str]], dict[str, str]]:
    known: dict[str, set[str]] = {}
    external: dict[str, str] = {}
    ceiling, section, kind = 0, "", ""
    for line in LEDGER.read_text().splitlines() if LEDGER.exists() else []:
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


def main() -> int:
    ceiling, known, external = load()
    found = scan(external)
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
    if new or fixed or total > ceiling:
        return 1
    if total < ceiling:
        print(f"Lower ceiling in .blueprint/dead-ends.yaml to {total}.")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
