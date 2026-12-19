"""Language law: HorseGPT is TypeScript (app, server functions) + SQL (database) + Python (scripts and data loads).
Shell is allowed for small run scripts. Any other code language in the repo fails the gate (Kinnon, Dec 19, 2026:
"so it's all the same across the entire app"). Adding a language needs his yes by name."""

import subprocess
import sys
from pathlib import Path

ALLOWED = {".ts", ".tsx", ".js", ".mjs", ".cjs", ".sql", ".py", ".sh"}
CODE = {
    ".rs",
    ".go",
    ".c",
    ".cc",
    ".cpp",
    ".cxx",
    ".h",
    ".hpp",
    ".java",
    ".kt",
    ".scala",
    ".rb",
    ".php",
    ".cs",
    ".swift",
    ".m",
    ".dart",
    ".ex",
    ".exs",
    ".zig",
    ".lua",
    ".pl",
    ".r",
    ".jl",
    ".hs",
    ".clj",
    ".fs",
    ".vb",
}


def main() -> int:
    root = Path(__file__).resolve().parents[1]
    files = subprocess.check_output(["git", "-C", str(root), "ls-files", "-z"], text=True).split("\0")
    bad = sorted(f for f in files if Path(f).suffix.lower() in CODE - ALLOWED)
    for f in bad:
        print(f"{f}: not an allowed language (TypeScript, SQL, Python, shell)")
    print(f"language law: {len(bad)} file(s) in other languages")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
