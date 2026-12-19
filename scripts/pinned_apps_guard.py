"""Gate: no app may build its own pinned-apps or installed-apps table before App Store (Phase 7).
Kinnon, Dec 19 03:03 UTC: social-feed and app-shell must not build a competing pinned-apps table; App Store owns
install and pin once every app has a manifest. Fails on any change file that creates such a table."""

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MIGRATIONS = ROOT / "web/supabase/migrations"
PIN_TABLE = re.compile(
    r"create\s+table\s+(?:if\s+not\s+exists\s+)?(?:\w+\.)?"
    r"(\w*(?:pinned|installed|dock)_?(?:mini_?)?apps?\w*|\w*apps?_(?:pins|installs|dock)\w*)",
    re.IGNORECASE,
)


def main() -> int:
    hits = [(p.name, m.group(1)) for p in sorted(MIGRATIONS.glob("*.sql")) for m in PIN_TABLE.finditer(p.read_text())]
    for name, table in hits:
        print(f"{name}: creates {table}; pinned or installed apps belong to app-store (Phase 7)")
    print(f"pinned-apps guard: {len(hits)} problem(s)")
    return 1 if hits else 0


if __name__ == "__main__":
    sys.exit(main())
