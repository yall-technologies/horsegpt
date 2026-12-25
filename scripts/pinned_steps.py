"""Gate: every outside build step runs one exact version, named by its commit, and every download is checked by its sum.

A tag such as @v4 can be moved to other code by whoever owns that step; a commit can't.
Usage: python3 scripts/pinned_steps.py [folder of workflows]
"""

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
USES = re.compile(r"^\s*(?:-\s*)?uses:\s*[\"']?([^\s\"'#]+)")
COMMIT = re.compile(r"@[0-9a-f]{40}$|@sha256:[0-9a-f]{64}$")
IMAGE = re.compile(r"^\s*(?:image|container):\s*[\"']?([^\s\"'#{]+)")
PIPED = re.compile(r"\b(?:curl|wget)\b[^#\n]*\|\s*(?:sudo\s+)?(?:tar|sh|bash|python3?|node)\b")


def problems(name: str, text: str) -> list[str]:
    """What in one workflow file isn't tied to an exact version."""
    out = []
    for number, line in enumerate(text.splitlines(), 1):
        step, image = USES.match(line), IMAGE.match(line)
        ref = (step or image)[1] if step or image else ""
        if ref and not ref.startswith("./") and not COMMIT.search(ref):
            out.append(f"{name}:{number}: {ref} isn't tied to an exact version")
        if PIPED.search(line):
            out.append(f"{name}:{number}: a download runs or unpacks before its sum is checked")
    return out


def main() -> int:
    folder = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / ".github" / "workflows"
    files = sorted(p for p in folder.iterdir() if p.suffix in {".yml", ".yaml"})
    found = [p for f in files for p in problems(f.name, f.read_text())]
    print("\n".join(found + [f"pinned steps: {len(files)} workflow files, {len(found)} problem(s)"]))
    return 1 if found or not files else 0


if __name__ == "__main__":
    sys.exit(main())
