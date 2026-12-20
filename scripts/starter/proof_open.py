#!/usr/bin/env python3
"""Proof stays open. The builder cannot mark work verified. Exit 1 on a self-grade."""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[2]
PROOF = ROOT / ".blueprint" / "proof"
BAD = ("verified: true", "status: verified", "status: complete", "builder verified")


def main() -> int:
    problems = []
    if PROOF.is_dir():
        for f in PROOF.rglob("*"):
            if not f.is_file():
                continue
            text = f.read_text(errors="replace").lower()
            if any(bit in text for bit in BAD) and "inspector" not in text:
                problems.append(f"{f.relative_to(ROOT)}: proof marked done without an inspector grade")
    for p in problems:
        print(p)
    print(f"proof open: {len(problems)} self-grade(s)")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
