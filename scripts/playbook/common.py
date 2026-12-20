"""Shared reading of the playbooks: load each yaml, its canonical hash, the template, the lock and the proof records."""

import hashlib
import os
import re
import json
from pathlib import Path

import yaml

# In CI the base branch's copy of these checks runs against the PR checkout named by PLAYBOOK_ROOT.
ROOT = Path(os.environ.get("PLAYBOOK_ROOT") or Path(__file__).resolve().parents[2]).resolve()
BOOKS = ROOT / ".blueprint" / "playbooks"
TEMPLATE = BOOKS / "_template.yaml"
LOCK = BOOKS / "lock.yaml"
PROOF = ROOT / ".blueprint" / "proof"
LESSONS = ROOT / ".blueprint" / "lessons"
MIG = ROOT / "web" / "supabase" / "migrations"
SYNC_MARK = "_horsegpt_playbooks_sync_"
APPROVAL_ID = re.compile(r"cmsg_[A-Za-z0-9]{20,}")  # Kinnon's message id (the registry will resolve it)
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


def path_match(path: str, pattern: str) -> bool:
    """Glob match where * stays inside one folder and ** crosses folders (fnmatch lets * cross folders)."""
    rx, i = "", 0
    while i < len(pattern):
        if pattern.startswith("**/", i):
            rx, i = rx + "(?:.*/)?", i + 3
        elif pattern.startswith("**", i):
            rx, i = rx + ".*", i + 2
        elif pattern[i] == "*":
            rx, i = rx + "[^/]*", i + 1
        elif pattern[i] == "?":
            rx, i = rx + "[^/]", i + 1
        else:
            rx, i = rx + re.escape(pattern[i]), i + 1
    return re.fullmatch(rx, path) is not None
