"""S-0-03-05: write backfill proof records for PRs 22-28 and name every gap as unknown (rule PB-5).
Usage: python3 scripts/playbook/backfill.py"""

from __future__ import annotations

import yaml

from common import PROOF, lock, playbooks

# Facts from GitHub on 2026-12-20. merged=false means the PR closed without landing on main.
PRS = [
    {"n": 22, "playbook": "mini-app", "title": "Phase 3 Track B: My Horses and Messages",
     "url": "https://github.com/yall-technologies/horsegpt/pull/22", "merged": False,
     "item": "E-3-01", "note": "closed unmerged; join-up was PR 32"},
    {"n": 23, "playbook": "mini-app", "title": "Phase 3 Track C: StatBook",
     "url": "https://github.com/yall-technologies/horsegpt/pull/23", "merged": False,
     "item": "E-3-03", "note": "closed unmerged; join-up was PR 32"},
    {"n": 24, "playbook": "mini-app", "title": "Phase 3 Track A: Corral",
     "url": "https://github.com/yall-technologies/horsegpt/pull/24", "merged": False,
     "item": "E-3-04", "note": "closed unmerged; join-up was PR 32"},
    {"n": 25, "playbook": "db-change", "title": "db checker: SET ROLE vs column named role",
     "url": "https://github.com/yall-technologies/horsegpt/pull/25", "merged": True,
     "item": "S-0-02-08", "sha": "7ee106360273fcd14f28ef2bac3e43fb23278694"},
    {"n": 26, "playbook": "site-load", "title": "Pull horse sites and entry apps into yalls-backend",
     "url": "https://github.com/yall-technologies/horsegpt/pull/26", "merged": False,
     "item": "E-D-01", "note": "closed unmerged; loads ran on yalls-backend"},
    {"n": 27, "playbook": "record-merge", "title": "Matching rule pack",
     "url": "https://github.com/yall-technologies/horsegpt/pull/27", "merged": False,
     "item": "E-D-04", "note": "closed unmerged; pack lives on archive/blueprint/matching-pack-20261219"},
    {"n": 28, "playbook": "db-change", "title": "Complete records across every source",
     "url": "https://github.com/yall-technologies/horsegpt/pull/28", "merged": True,
     "item": "E-D-03", "sha": "303826a0f168686dd3a08a7b2bdff78b5d4f9ab0"},
]


def record(pr: dict) -> dict:
    book = playbooks()[pr["playbook"]]
    steps = {}
    for st in book["steps"]:
        steps[st["id"]] = {
            "status": "unknown",
            "why": (
                f"backfill of PR {pr['n']}: "
                f"{pr.get('note') or 'merged; evidence was not stored as a playbook record'}"
            ),
        }
    if pr.get("merged") and pr.get("sha"):
        for st in book["steps"]:
            if "commit" in st["must_leave"]:
                steps[st["id"]] = {"status": "done", "evidence": [{"kind": "commit", "ref": pr["sha"]}]}
                break
    return {
        "playbook": pr["playbook"],
        "playbook_hash": lock()["hashes"][pr["playbook"]],
        "subject": {"kind": "pr", "ref": f"pr-{pr['n']}"},
        "roadmap_item": pr["item"],
        "status": "backfill",
        "pr": pr["url"],
        "title": pr["title"],
        "merged": pr["merged"],
        "steps": steps,
    }


def main() -> int:
    written = 0
    for pr in PRS:
        folder = PROOF / pr["playbook"]
        folder.mkdir(parents=True, exist_ok=True)
        path = folder / f"backfill-pr{pr['n']}.yaml"
        path.write_text(yaml.safe_dump(record(pr), sort_keys=False))
        written += 1
        print(path)
    print(f"backfill: {written} records")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
