"""Policy law: every horsegpt.system_settings and feature_flags key the change files create is listed in
web/src/core/policy (settings.ts, switches.ts), and the registry names no key the database lacks. Exits 1 on drift."""

import re
import sys
from pathlib import Path

WEB = Path(__file__).resolve().parent.parent / "web"
POL = WEB / "src" / "core" / "policy"
INSERT = re.compile(
    r"insert into horsegpt\.(system_settings|feature_flags)\s*\([^)]*\)\s*(?:values)?(.*?);[ \t]*(?:--[^\n]*)?$",
    re.S | re.M,
)
KEY = re.compile(r"\(\s*'([a-z_0-9]+)'")
# The starting files (20261218000000-06) are a pg_dump of live: one json_populate_record row per insert.
DUMPED = re.compile(
    r"insert into horsegpt\.(system_settings|feature_flags) overriding system value select \* from "
    r"json_populate_record\(null::horsegpt\.\1, E?'\{\"key\":\"([a-z_0-9]+)\""
)
ENTRY = re.compile(r"^\s*([a-z_0-9]+): \{ table: ", re.M)
FILES = {"system_settings": "settings.ts", "feature_flags": "switches.ts"}


def main() -> int:
    db: dict[str, set[str]] = {t: set() for t in FILES}
    for mig in sorted((WEB / "supabase" / "migrations").glob("*.sql")):
        for table, body in INSERT.findall(mig.read_text()):
            db[table] |= set(KEY.findall(body))
        for table, key in DUMPED.findall(mig.read_text()):
            db[table].add(key)
    problems = []
    for table, fname in FILES.items():
        reg = set(ENTRY.findall((POL / fname).read_text()))
        problems += [f"{table}.{k}: in the database, missing from core/policy/{fname}" for k in sorted(db[table] - reg)]
        extra = sorted(reg - db[table])
        problems += [f"{table}.{k}: in core/policy/{fname}, never created by a change file" for k in extra]
    for p in problems:
        print(p)
    print(f"policy: {sum(map(len, db.values()))} database keys, {len(problems)} problems")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
