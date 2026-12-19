"""Shared reading of the playbooks: load each yaml, its canonical hash, the template, the lock and the proof records."""

import hashlib
import json
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]
BOOKS = ROOT / ".blueprint" / "playbooks"
TEMPLATE = BOOKS / "_template.yaml"
LOCK = BOOKS / "lock.yaml"
PROOF = ROOT / ".blueprint" / "proof"
LESSONS = ROOT / ".blueprint" / "lessons"
MIG = ROOT / "web" / "supabase" / "migrations"
SYNC_MARK = "_horsegpt_playbooks_sync_"
PRE_RUN = ("before_pr", "in_pr", "before_merge")


def load_yaml(path: Path) -> dict:
    data = yaml.safe_load(path.read_text())
    return data if isinstance(data, dict) else {}


def template() -> dict:
    return load_yaml(TEMPLATE)


def playbooks() -> dict[str, dict]:
    return {p.stem: load_yaml(p) for p in sorted(BOOKS.glob("*.yaml")) if p.name not in ("_template.yaml", "lock.yaml")}


def canonical(body: dict) -> str:
    return json.dumps(body, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def digest(body: dict) -> str:
    return hashlib.sha256(canonical(body).encode()).hexdigest()


def lock() -> dict:
    return load_yaml(LOCK) if LOCK.exists() else {}


def slug(text: str) -> str:
    return "".join(c if c.isalnum() else "-" for c in text.lower()).strip("-")
