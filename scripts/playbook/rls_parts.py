#!/usr/bin/env python3
"""Runs one part of the row security tests, so that they can run side by side on a few machines, each with its own
fresh database. Used by .github/workflows/web-ci.yml. To run them all on one machine: npm run test:db.
Usage, from the folder web/: DATABASE_URL=postgres://... APPLY_MIGRATIONS=1 rls_parts.py 2 4    part 2 of 4"""

import subprocess
import sys
import time
from pathlib import Path

FOLDER = "supabase/test"
FILES = "rls_*.mjs"
ALONE = "rls_every_table.mjs"  # about as long as a third of all the others together, so part 1 runs nothing else
FIRST = "scripts/rls-test.mjs"  # applies every database file, then runs the first tests


def share(names: list[str], part: int, of: int) -> list[str]:
    """The test files of one part; the parts together hold each file once."""
    if of < 2 or not 1 <= part <= of:
        sys.exit(f"row security tests: there is no part {part} of {of}")
    if part == 1:
        return [n for n in names if n == ALONE]
    return sorted(n for n in names if n != ALONE)[part - 2::of - 1]


def main() -> int:
    part, of = int(sys.argv[1]), int(sys.argv[2])
    mine = share([p.name for p in Path(FOLDER).glob(FILES)], part, of)
    if not mine:
        print(f"row security tests: part {part} of {of} has nothing to run")
        return 1
    for file in (FIRST, *(f"{FOLDER}/{n}" for n in mine)):
        began = time.monotonic()
        code = subprocess.run(["node", file], check=False).returncode
        print(f"{file}: {time.monotonic() - began:.1f} s", flush=True)
        if code:
            print(f"FAILED: {file}")
            return 1
    print(f"part {part} of {of}: {len(mine)} files passed")
    return 0


if __name__ == "__main__":
    sys.exit(main())
