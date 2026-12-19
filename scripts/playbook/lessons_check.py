"""Rule PB-2: lessons are append-only. Every file in .blueprint/lessons must start with exactly its text on the base
branch (old lines never change), and every playbook has a lessons file.
Usage: python3 scripts/playbook/lessons_check.py [--base origin/main]"""

import subprocess
import sys

from common import LESSONS, ROOT, playbooks


def base_text(base: str, rel: str) -> str | None:
    run = subprocess.run(["git", "show", f"{base}:{rel}"], cwd=ROOT, capture_output=True, text=True)
    return run.stdout if run.returncode == 0 else None


def main() -> int:
    base = sys.argv[sys.argv.index("--base") + 1] if "--base" in sys.argv else "origin/main"
    probs = []
    for pid in playbooks():
        f = LESSONS / f"{pid}.yaml"
        if not f.exists():
            probs.append(f"{pid}: no lessons file {f.relative_to(ROOT)}")
            continue
        old = base_text(base, str(f.relative_to(ROOT)))
        if old is not None and not f.read_text().startswith(old):
            probs.append(f"{pid}: lessons changed above the end (append only, rule PB-2)")
    for p in probs:
        print(p)
    print(f"lessons: {len(playbooks())} files, {len(probs)} problems")
    return 1 if probs else 0


if __name__ == "__main__":
    sys.exit(main())
