"""Checks the matching rule pack (.blueprint/matching): every file parses, every scenario has the required keys,
ids are unique and use their area letter, every setting a file names exists, and every flow has Mermaid text."""

import re
import sys
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1] / ".blueprint" / "matching"
REQUIRED = ("id", "case", "signal", "method", "score", "action", "tags", "appeal", "ai")
ID_RE = re.compile(r"^[HPEVROBAQGD]-\d{2,3}$")


def load(path: Path):
    return yaml.safe_load(path.read_text())


def check_scenarios(errors: list[str]) -> int:
    seen: set[str] = set()
    count = 0
    for path in sorted((ROOT / "scenarios").glob("*.yaml")):
        for sc in load(path).get("scenarios", []):
            count += 1
            sid = str(sc.get("id"))
            missing = [k for k in REQUIRED if k not in sc]
            if missing:
                errors.append(f"{path.name} {sid}: missing {', '.join(missing)}")
            if not ID_RE.match(sid):
                errors.append(f"{path.name} {sid}: bad id")
            if sid in seen:
                errors.append(f"{path.name} {sid}: id used twice")
            seen.add(sid)
    return count


def check_settings(errors: list[str]) -> None:
    known = set(load(ROOT / "settings.yaml")["settings"])
    for path in ROOT.rglob("*.yaml"):
        for name in set(re.findall(r"\bmatch\.[a-z_]+", path.read_text())):
            if name not in known:
                errors.append(f"{path.relative_to(ROOT)}: names unknown setting {name}")


def check_flows(errors: list[str]) -> None:
    for flow in load(ROOT / "flows.yaml")["flows"]:
        if not str(flow.get("mermaid", "")).lstrip().startswith("flowchart"):
            errors.append(f"flows.yaml {flow.get('id')}: no Mermaid flowchart")


def main() -> int:
    errors: list[str] = []
    for path in ROOT.rglob("*.yaml"):
        try:
            load(path)
        except yaml.YAMLError as exc:
            errors.append(f"{path.relative_to(ROOT)}: does not parse ({exc})")
    if errors:
        print("\n".join(errors))
        return 1
    count = check_scenarios(errors)
    check_settings(errors)
    check_flows(errors)
    print("\n".join(errors))
    print(f"matching pack: {count} scenarios, {len(errors)} problem(s)")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
