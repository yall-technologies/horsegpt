"""300-line law for the languages ESLint doesn't read: Python and shell.
Counts code lines only (blank and comment-only lines skipped, like the ESLint rule). Exit 1 on any file over."""

import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent / "starter"))
from policy_db import decide

LIMIT = 300
COMMENT = {".py": ("#",), ".sh": ("#",)}
EXEMPT_PARTS = ("migrations/", "undo/", "fixtures/")  # same exemptions as web/eslint/exemptions.mjs


def code_lines(path: Path, marks: tuple[str, ...]) -> int:
    lines = (raw.strip() for raw in path.read_text(errors="replace").splitlines())
    return sum(1 for line in lines if line and not line.startswith(marks))


def main() -> int:
    root = Path(__file__).resolve().parents[1]
    files = subprocess.check_output(
        ["git", "-C", str(root), "ls-files", "-z", "--cached", "--others", "--exclude-standard"], text=True
    ).split("\0")
    over = []
    for f in files:
        marks = COMMENT.get(Path(f).suffix)
        if marks and not any(p in f for p in EXEMPT_PARTS):
            n = code_lines(root / f, marks)
            if n > LIMIT:
                over.append((n, f))
    problems = [f"{f}: {n} code lines (max {LIMIT})" for n, f in sorted(over, reverse=True)]
    print(f"line law (py, sh): {len(over)} file(s) over {LIMIT}")
    return decide("guard_line_law", "rule_line_law", problems)


if __name__ == "__main__":
    sys.exit(main())
