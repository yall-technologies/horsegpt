"""Policy law: every horsegpt.system_settings and feature_flags key the change files create is listed in
web/src/core/policy (settings.ts, switches.ts), and the registry names no key the database lacks. Exits 1 on drift.
A list may be kept in parts: settings.ts spreads settings-<app>.ts into its own list. A part counts only when it is both
imported and spread there, so a part nothing uses is still reported.
Once the apps have their own files (web/src/apps/<app>/manifest.json), the keys are read from there instead, and count
only while settings.ts and switches.ts pass the made list on to the site."""

import re
import sys
from pathlib import Path

sys.path.append(str(Path(__file__).resolve().parent / "blueprint"))
from app_lists import has_apps, rules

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
PART = re.compile(r'^import \{ ([A-Z_]+) \} from "\./([a-z]+-[a-z-]+)";$', re.M)
PARTS = {"settings.ts": "settings", "switches.ts": "switches"}
FILES = {"system_settings": "settings.ts", "feature_flags": "switches.ts"}


def registry_text(fname: str, folder: Path = POL) -> str:
    """One list's own lines, followed by those of every part it really spreads."""
    text = (folder / fname).read_text()
    stem = fname.removesuffix(".ts")
    spread = [file for name, file in PART.findall(text) if f"\n  ...{name},\n" in text]
    parts = [f"{file}.ts" for file in spread if file.startswith(f"{stem}-")]
    return "\n".join([text, *((folder / part).read_text() for part in parts)])


def registered(fname: str) -> set[str]:
    """Every key the site knows from one list, whichever way the lists are kept."""
    return set(rules(PARTS[fname])) if has_apps() else set(ENTRY.findall(registry_text(fname)))


def main() -> int:
    db: dict[str, set[str]] = {t: set() for t in FILES}
    for mig in sorted((WEB / "supabase" / "migrations").glob("*.sql")):
        for table, body in INSERT.findall(mig.read_text()):
            db[table] |= set(KEY.findall(body))
        for table, key in DUMPED.findall(mig.read_text()):
            db[table].add(key)
    problems = []
    for table, fname in FILES.items():
        reg = registered(fname)
        problems += [f"{table}.{k}: in the database, missing from core/policy/{fname}" for k in sorted(db[table] - reg)]
        extra = sorted(reg - db[table])
        problems += [f"{table}.{k}: in core/policy/{fname}, never created by a change file" for k in extra]
    for p in problems:
        print(p)
    print(f"policy: {sum(map(len, db.values()))} database keys, {len(problems)} problems")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
