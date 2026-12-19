"""Mini-app manifest law: every app under web/src/features has manifest.ts and index.ts, is listed in
web/src/features/index.ts, and its manifest matches its code (every table/function it uses is declared in owns or
reads, nothing is owned by two apps, every declared route exists). Prints each problem; exits 1 if any."""

import json
import re
import sys
from pathlib import Path

WEB = Path(__file__).resolve().parent.parent / "web"
FEATS = WEB / "src" / "features"
DB_CALL = re.compile(r'\.(?:from|rpc)\("([a-z_]+)"')
FIELD = re.compile(r"^\s*(owns|reads|routes):\s*(\[.*?\]),", re.M | re.S)


def manifest_fields(path: Path) -> dict[str, list[str]]:
    return {k: json.loads(v) for k, v in FIELD.findall(path.read_text())}


def route_exists(route: str) -> bool:
    parts = [p for p in route.strip("/").split("/") if p]
    for f in (WEB / "app").rglob("*"):
        if f.name not in ("page.tsx", "route.ts"):
            continue
        got = [p for p in f.parent.relative_to(WEB / "app").parts if not p.startswith("(")]
        if got == parts:
            return True
    return False


def main() -> int:
    problems: list[str] = []
    apps = sorted(p.name for p in FEATS.iterdir() if p.is_dir())
    listing = (FEATS / "index.ts").read_text() if (FEATS / "index.ts").exists() else ""
    owner: dict[str, str] = {}
    for app in apps:
        folder = FEATS / app
        for need in ("manifest.ts", "index.ts"):
            if not (folder / need).exists():
                problems.append(f"{app}: no {need}")
        if f'from "./{app}"' not in listing:
            problems.append(f"{app}: not listed in web/src/features/index.ts")
        if not (folder / "manifest.ts").exists():
            continue
        m = manifest_fields(folder / "manifest.ts")
        declared = set(m.get("owns", [])) | set(m.get("reads", []))
        for name in m.get("owns", []):
            if name in owner:
                problems.append(f"{name}: owned by both {owner[name]} and {app}")
            owner[name] = app
        used = set()
        for f in folder.rglob("*.ts*"):
            used |= set(DB_CALL.findall(f.read_text()))
        for name in sorted(used - declared):
            problems.append(f"{app}: uses {name} but its manifest doesn't declare it (owns or reads)")
        for route in m.get("routes", []):
            if not route_exists(route):
                problems.append(f"{app}: route {route} has no page or route file in web/app")
    for p in problems:
        print(p)
    print(f"manifest law: {len(apps)} apps, {len(problems)} problem(s)")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
