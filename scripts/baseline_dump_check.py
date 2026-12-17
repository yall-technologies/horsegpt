#!/usr/bin/env python3
"""Check a structure-only dump of the HorseGPT database before it becomes the clean starting file.

Counts tables, functions, access rules and triggers per section, and fails if a section is
missing or far smaller than the live database (counted Dec 17: horsegpt 297 tables / 898
functions, horsegpt_lockbox 39 / 6, public 0 / 4). Also fails if the dump holds row data
or touches sections that belong to other systems (mail, fleet_ops, yalls_id).
Usage: python3 scripts/baseline_dump_check.py baseline_schema.sql
"""
import re
import sys
from collections import Counter

MINIMUMS = {"horsegpt": (250, 800), "horsegpt_lockbox": (30, 4)}
OTHER_SYSTEMS = ("mail", "fleet_ops", "yalls_id")


def count(sql: str) -> dict[str, Counter]:
    pats = {
        "tables": r'CREATE TABLE (?:IF NOT EXISTS )?"?(\w+)"?\.',
        "functions": r'CREATE (?:OR REPLACE )?FUNCTION "?(\w+)"?\.',
        "policies": r'CREATE POLICY .*? ON "?(\w+)"?\.',
        "triggers": r'CREATE (?:OR REPLACE )?TRIGGER .*? ON "?(\w+)"?\.',
    }
    return {k: Counter(re.findall(p, sql, flags=re.IGNORECASE)) for k, p in pats.items()}


def main(path: str) -> int:
    sql = open(path, encoding="utf-8").read()
    counts = count(sql)
    problems = []
    for schema in ("horsegpt", "horsegpt_lockbox", "public"):
        print(f"{schema}: " + ", ".join(f"{k} {counts[k][schema]}" for k in counts))
    for schema, (t_min, f_min) in MINIMUMS.items():
        if counts["tables"][schema] < t_min or counts["functions"][schema] < f_min:
            problems.append(f"{schema} looks incomplete")
    if re.search(r"^(INSERT INTO|COPY) ", sql, flags=re.MULTILINE):
        problems.append("dump contains row data; it must be structure only")
    for other in OTHER_SYSTEMS:
        if re.search(rf'CREATE (?:TABLE|SCHEMA|(?:OR REPLACE )?FUNCTION) (?:IF NOT EXISTS )?"?{other}"?[ .]', sql, flags=re.IGNORECASE):
            problems.append(f"dump creates objects in {other} (another system's section)")
    for p in problems:
        print("PROBLEM:", p)
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1]))
