"""Read every .blueprint/roadmap/<phase>.yaml listed in roadmap.yaml into one list of items, in order."""

from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]
DIR = ROOT / ".blueprint" / "roadmap"


def index() -> dict:
    return yaml.safe_load((DIR / "roadmap.yaml").read_text())


def items() -> list[dict]:
    out: list[dict] = []
    for name in index()["files"]:
        doc = yaml.safe_load((DIR / f"{name}.yaml").read_text())
        for item in doc["items"]:
            item["phase"] = doc["phase"]["id"]
            out.append(item)
    return sorted(out, key=lambda i: i["order"])
