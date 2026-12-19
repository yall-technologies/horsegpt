"""Event law: web/src/core/events/registry.ts is the one list of async events. Checks that (1) the newest
outbound_events kind CHECK in supabase/migrations has exactly the registry's names, (2) each event's emitter app
lists it in its manifest emits, and no manifest emits or consumes a name the registry lacks. Exits 1 on any problem."""

import re
import sys
from pathlib import Path

WEB = Path(__file__).resolve().parent.parent / "web"
REG = WEB / "src" / "core" / "events" / "registry.ts"
FEATS = WEB / "src" / "features"
MIGS = WEB / "supabase" / "migrations"
ENTRY = re.compile(r'^\s*([a-z_]+): \{ schema: \w+, emitter: "([a-z-]+)"', re.M)
CHECK = re.compile(r"outbound_events_kind_check check \(kind in \((.*?)\)\)", re.S)
# The starting files (20261218000000-06) are a pg_dump of live, which writes the same rule as kind = ANY (ARRAY[...]).
DUMPED = re.compile(r'"outbound_events_kind_check" CHECK \(\("kind" = ANY \(ARRAY\[(.*?)\]\)\)\)', re.S)
LIST = re.compile(r"^\s*(emits|consumes):\s*\[(.*?)\],", re.M | re.S)


def names(text: str) -> set[str]:
    return set(re.findall(r'["\']([a-z_]+)["\']', text))


def main() -> int:
    problems: list[str] = []
    reg = dict(ENTRY.findall(REG.read_text()))
    db: set[str] = set()
    for mig in sorted(MIGS.glob("*.sql")):
        text = mig.read_text()
        hits = sorted([*CHECK.finditer(text), *DUMPED.finditer(text)], key=lambda m: m.start())
        for found in hits:
            db = names(found.group(1).replace('::"text"', ""))
    for n in sorted(db ^ set(reg)):
        where = "database only" if n in db else "registry only"
        problems.append(f"event {n}: {where} (newest outbound_events_kind_check vs core/events/registry.ts)")
    declared: dict[str, set[str]] = {}
    for m in sorted(FEATS.glob("*/manifest.ts")):
        app = m.parent.name
        for field, body in LIST.findall(m.read_text()):
            got = names(body)
            for n in sorted(got - set(reg)):
                problems.append(f"{app}: {field} {n}, not in the event registry")
            if field == "emits":
                declared[app] = got
    for n, app in sorted(reg.items()):
        if n not in declared.get(app, set()):
            problems.append(f"event {n}: registry says {app} emits it, but its manifest doesn't")
    for p in problems:
        print(p)
    print(f"events: {len(reg)} in registry, {len(db)} in database, {len(problems)} problems")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
