"""The settings example file names every setting the app reads, and nothing the app no longer reads (SAAS-090).
Names only: no value is read or printed. Give a file with the names Vercel holds, one a line, to compare those too.
Usage: python3 scripts/env_names.py [vercel-names.txt]"""

import re
import sys
from pathlib import Path

WEB = Path(__file__).resolve().parents[1] / "web"
EXAMPLE = WEB / ".env.example"
FOLDERS = ("src", "app", "lib", "components")
READ = re.compile(r"""(?:\benv|\be)\??(?:\.|\[["'])([A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+)\b""")
COMMENT = re.compile(r"/\*.*?\*/|(?<!:)//[^\n]*", re.S)
LINE = re.compile(r"^([A-Z][A-Z0-9_]+)=(.*)$", re.M)
# Set by Vercel, Next.js or GitHub themselves, or a browser error constant.
SET_FOR_US = {"NODE_ENV", "NEXT_RUNTIME", "GITHUB_ACTIONS", "PERMISSION_DENIED", "VERCEL_ENV", "VERCEL_URL"} | {
    "VERCEL_GIT_COMMIT_SHA",
    "VERCEL_GIT_COMMIT_REF",
}


def names_read(text: str) -> set[str]:
    """Every setting a piece of code reads, comments left out."""
    return set(READ.findall(COMMENT.sub("", text))) - SET_FOR_US


def app_names() -> set[str]:
    root = [f for f in WEB.glob("*.ts") if "playwright" not in f.name]
    files = root + [f for d in FOLDERS for f in (WEB / d).rglob("*.ts*")]
    return set().union(*(names_read(f.read_text()) for f in files))


def problems(read: set[str], example: str) -> list[str]:
    listed = dict(LINE.findall(example))
    secrets = [n for n, v in listed.items() if v and re.search(r"KEY|SECRET|TOKEN|PASSWORD|_URL$|SALT", n)]
    return (
        [f"{n}: the app reads it, .env.example doesn't name it" for n in sorted(read - listed.keys())]
        + [f"{n}: in .env.example, but the app no longer reads it" for n in sorted(listed.keys() - read)]
        + [f"{n}: .env.example holds a value; it must hold names only" for n in secrets]
    )


def main() -> int:
    read = app_names()
    found = problems(read, EXAMPLE.read_text())
    print(*found, sep="\n", end="\n" if found else "")
    print(f"env names: {len(read)} read by the app, {len(found)} problem(s)")
    if len(sys.argv) > 1:
        held = set(Path(sys.argv[1]).read_text().split())
        print("read but not set in Vercel:", *sorted(read - held))
        print("set in Vercel but not read:", *sorted(held - read))
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main())
