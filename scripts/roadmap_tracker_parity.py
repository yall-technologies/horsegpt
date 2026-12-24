"""Tracker/YAML parity: every phase and item in .blueprint/roadmap maps to the Admin Studio tracker.

The tracker derives phase tabs from live horsegpt.roadmap_items pillars. This check reads the YAML
and the seed SQL (the git source of those rows) and refuses hardcoded phase lists or static counts.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]
ROADMAP = ROOT / ".blueprint" / "roadmap"
MIGRATIONS = ROOT / "web" / "supabase" / "migrations"
SEED_FILES = "*_horsegpt_roadmap_items*.sql"
TRACKER = ROOT / "web" / "src" / "features" / "admin-studio"
PHASE_LIST = re.compile(r"""\[[^\]]*['"]P0['"][^\]]*['"]P1['"]""")
SEED_ROW = re.compile(
    r"^\('([^']+)', '(epic|story)', (?:null|'[^']*'), (\d+), '([^']+)'",
    re.M,
)


def yaml_index() -> dict:
    path = ROADMAP / "roadmap.yaml"
    if not path.exists():
        raise FileNotFoundError("missing .blueprint/roadmap/roadmap.yaml")
    data = yaml.safe_load(path.read_text())
    return data if isinstance(data, dict) else {}


def yaml_items() -> tuple[list[str], list[dict]]:
    idx = yaml_index()
    files = idx.get("files") or []
    phases: list[str] = []
    items: list[dict] = []
    for stem in files:
        path = ROADMAP / f"{stem}.yaml"
        if not path.exists():
            raise FileNotFoundError(f"missing {path.relative_to(ROOT)}")
        body = yaml.safe_load(path.read_text()) or {}
        phase = str((body.get("phase") or {}).get("id") or "")
        if not phase:
            raise ValueError(f"{path.name}: phase.id is missing")
        phases.append(phase)
        for raw in body.get("items") or []:
            items.append({**raw, "phase": phase})
    extra = sorted(p.name for p in ROADMAP.glob("p*.yaml") if p.stem not in set(files))
    if extra:
        raise ValueError("phase files not listed in roadmap.yaml: " + ", ".join(extra))
    return phases, items


def seed_text() -> str:
    """Every change file that seeds roadmap rows, oldest first."""
    return "\n".join(path.read_text() for path in sorted(MIGRATIONS.glob(SEED_FILES)))


def seed_items() -> list[dict]:
    text = seed_text()
    rows = []
    for item_id, kind, order, pillar in SEED_ROW.findall(text):
        rows.append({"id": item_id, "kind": kind, "order": int(order), "phase": pillar})
    return rows


def tracker_problems() -> list[str]:
    bad: list[str] = []
    view = TRACKER / "domain" / "roadmap-view.ts"
    page = TRACKER / "components" / "roadmap-page.tsx"
    tabs = TRACKER / "components" / "roadmap-tablist.tsx"
    if not view.exists() or "phasesFromRows" not in view.read_text():
        bad.append("tracker must derive phases with phasesFromRows from live rows")
    if not page.exists() or "phasesFromRows" not in page.read_text():
        bad.append("roadmap page must call phasesFromRows")
    if not tabs.exists() or "role=\"tablist\"" not in tabs.read_text():
        bad.append("roadmap tabs must be an accessible tablist")
    for path in TRACKER.rglob("*.ts*"):
        text = path.read_text()
        if PHASE_LIST.search(text):
            bad.append(f"{path.relative_to(ROOT)}: hardcoded phase list")
    return bad


def problems() -> list[str]:
    bad: list[str] = []
    try:
        phases, items = yaml_items()
    except (FileNotFoundError, ValueError) as err:
        return [str(err)]
    seed = seed_items()
    if not seed:
        bad.append("seed SQL has no roadmap_items rows")
    yaml_ids = {str(i.get("id")) for i in items}
    seed_ids = {r["id"] for r in seed}
    yaml_phases = set(phases)
    seed_phases = {r["phase"] for r in seed}
    for phase in phases:
        if phase not in seed_phases:
            bad.append(f"YAML phase {phase} has no tracker seed rows")
        if not any(i.get("phase") == phase for i in items):
            bad.append(f"YAML phase {phase} has zero items")
    for phase in sorted(seed_phases - yaml_phases):
        bad.append(f"seed phase {phase} is missing from .blueprint/roadmap")
    for item_id in sorted(yaml_ids - seed_ids):
        bad.append(f"YAML item {item_id} is an orphan: not in the tracker seed")
    for item_id in sorted(seed_ids - yaml_ids):
        bad.append(f"seed item {item_id} is an orphan: not in .blueprint/roadmap")
    for raw in items:
        phase = raw.get("phase")
        item_id = raw.get("id")
        seed_row = next((r for r in seed if r["id"] == item_id), None)
        if seed_row and seed_row["phase"] != phase:
            bad.append(f"{item_id}: YAML phase {phase} != seed pillar {seed_row['phase']}")
    bad += tracker_problems()
    return bad


def main() -> int:
    bad = problems()
    for line in bad:
        print(line)
    try:
        phases, items = yaml_items()
        seed = seed_items()
    except (FileNotFoundError, ValueError):
        phases, items, seed = [], [], []
    print(
        f"roadmap tracker parity: {len(phases)} yaml phases, {len(items)} yaml items, "
        f"{len({r['phase'] for r in seed})} seed phases, {len(seed)} seed items, {len(bad)} problem(s)"
    )
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
