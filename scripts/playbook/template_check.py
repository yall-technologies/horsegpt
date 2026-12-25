"""Rule PB-4: every playbook in .blueprint/playbooks matches the template (_template.yaml), or this fails and the
database refuses to load it. Usage: python3 scripts/playbook/template_check.py [file.yaml ...]"""

import re
import sys
from pathlib import Path

from common import BOOKS, load_yaml, template

WHO = {"builder", "inspector", "pipeline", "database", "kinnon"}
WHEN = {"before_pr", "in_pr", "before_merge", "after_merge", "runtime"}
SUBJECTS = {"pr", "load_run", "record_merge", "settings_change", "ai_rule_change", "event_record"}
CHECKERS = {"ci", "database", "inspector"}
ALWAYS = ("PB-6", "PB-7")  # use the keys and accounts already there; done means working live
STEP_ID = re.compile(r"^[A-Z]{2}-\d{1,2}$")


def problems(name: str, book: dict, tpl: dict) -> list[str]:
    out = [f"{name}: missing field {f}" for f in tpl["required_fields"] if f not in book]
    if out:
        return out
    if book["id"] != name:
        out.append(f"{name}: id {book['id']} must equal the file name")
    if not isinstance(book["version"], int) or book["version"] < 1:
        out.append(f"{name}: version must be a whole number from 1")
    if book["owner"] != "kinnon":
        out.append(f"{name}: owner must be kinnon")
    if book["subject"] not in SUBJECTS:
        out.append(f"{name}: subject {book['subject']} is not one of {sorted(SUBJECTS)}")
    if not set(book["checked_by"]) <= CHECKERS or not book["checked_by"]:
        out.append(f"{name}: checked_by must list some of {sorted(CHECKERS)}")
    trig = book["triggers"] or {}
    if not (trig.get("paths") or trig.get("runtime")):
        out.append(f"{name}: triggers needs paths or runtime")
    for rule in ALWAYS:
        if rule not in (book["standing_rules"] or []):
            out.append(f"{name}: standing_rules must hold {rule} ({', '.join(ALWAYS)} are in every playbook)")
    kinds, ids = set(), set()
    for i, step in enumerate(book["steps"] or []):
        where = f"{name} step {i + 1}"
        missing = [f for f in tpl["step_fields"] if f not in step]
        if missing:
            out.append(f"{where}: missing {', '.join(missing)}")
            continue
        if not STEP_ID.match(step["id"]) or step["id"] in ids:
            out.append(f"{where}: id {step['id']} must look like AB-1 and be unique")
        ids.add(step["id"])
        if step["who"] not in WHO or step["when"] not in WHEN:
            out.append(f"{where}: who must be one of {sorted(WHO)} and when one of {sorted(WHEN)}")
        bad = [k for k in step["must_leave"] or [] if k not in tpl["evidence_kinds"]]
        if not step["must_leave"] or bad:
            out.append(f"{where}: must_leave needs known evidence kinds (unknown: {bad})")
        kinds |= set(step["must_leave"] or [])
        if step["may_skip"] is not False and not (isinstance(step["may_skip"], str) and len(step["may_skip"]) > 10):
            out.append(f"{where}: may_skip must be false or a written reason")
    for need in tpl["required_steps"]:
        if need not in kinds:
            out.append(f"{name}: no step leaves {need} (required in every playbook)")
    return out


def main() -> int:
    tpl = template()
    every = [p for p in sorted(BOOKS.glob("*.yaml")) if not p.name.startswith("_") and p.name != "lock.yaml"]
    files = [Path(a) for a in sys.argv[1:]] or every
    found = []
    for f in files:
        found += problems(f.stem, load_yaml(f), tpl)
    for p in found:
        print(p)
    print(f"playbook template: {len(files)} playbooks, {len(found)} problems")
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main())
