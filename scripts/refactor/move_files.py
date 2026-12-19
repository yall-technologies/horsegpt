"""Move web/ files into a mini-app and fix every import that points at them, across the whole web/ tree.

Usage: python3 scripts/refactor/move_files.py plan.json     plan = {"old/path.tsx": "src/features/app/x.tsx", ...}
Paths are relative to web/. Rules for the rewritten import:
  - importer and target in the same mini-app: a relative path ("../domain/phone")
  - target outside any mini-app: the "@/" alias ("@/lib/data/safe")
  - target in a mini-app, importer elsewhere: "@features/<app>/<rest>" (then point it at a door by hand;
    the boundaries check fails until you do)
Relative specifiers keep their style in .mjs tests (node can't read the aliases), so tests stay runnable."""

import json
import os
import re
import subprocess
import sys
from pathlib import Path

WEB = Path(__file__).resolve().parents[2] / "web"
EXTS = (".ts", ".tsx", ".mjs", ".js")
SPEC = re.compile(r"""((?:from|import\(|import)\s*)(["'])([^"']+)\2""")


def strip_ext(p: str) -> str:
    return re.sub(r"\.(ts|tsx|mjs|js)$", "", p)


def resolve(importer: str, spec: str) -> str | None:
    if spec.startswith("@/"):
        return strip_ext(spec[2:])
    if spec.startswith("@features/"):
        return strip_ext("src/features/" + spec[len("@features/"):])
    if spec.startswith("@core/"):
        return strip_ext("src/core/" + spec[len("@core/"):])
    if spec.startswith("."):
        return strip_ext(os.path.normpath(os.path.join(os.path.dirname(importer), spec)))
    return None


def app_of(path: str) -> str | None:
    m = re.match(r"src/features/([^/]+)/", path)
    return m.group(1) if m else None


def relative(frm: str, to: str) -> str:
    r = os.path.relpath(to, os.path.dirname(frm))
    return r if r.startswith(".") else "./" + r


def new_spec(importer: str, target: str, old_spec: str, keep_ext: str) -> str:
    if importer.endswith(".mjs") and old_spec.startswith("."):
        return relative(importer, target) + keep_ext
    importer = strip_ext(importer)
    a, b = app_of(importer), app_of(target)
    if a and a == b:
        return relative(importer, target)
    if b:
        return "@features/" + target[len("src/features/"):]
    return "@/" + target


def main() -> None:
    full = json.loads(Path(sys.argv[1]).read_text())
    plan = {strip_ext(k): strip_ext(v) for k, v in full.items()}
    files = subprocess.run(["git", "ls-files", *[f"*{e}" for e in EXTS]], cwd=WEB, capture_output=True, text=True,
                           check=True).stdout.split()
    for old, new in full.items():
        (WEB / new).parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(["git", "mv", old, new], cwd=WEB, check=True)
    moved = {strip_ext(o): n for o, n in full.items()}
    for f in files:
        now = moved.get(strip_ext(f), f)
        text = (WEB / now).read_text()

        def fix(m: re.Match, f: str = f, now: str = now) -> str:
            spec = m.group(3)
            target = resolve(f, spec)
            if target is None:
                return m.group(0)
            ext = re.search(r"\.(ts|tsx|mjs|js)$", spec)
            if target in plan:
                dest = plan[target]
            elif strip_ext(f) in moved and spec.startswith("."):
                dest = target  # the importer moved, so its relative path to an unmoved file changes
            else:
                return m.group(0)
            return f"{m.group(1)}{m.group(2)}{new_spec(now, dest, spec, ext.group(0) if ext else '')}{m.group(2)}"

        out = SPEC.sub(fix, text)
        if out != text:
            (WEB / now).write_text(out)
            print("fixed imports:", now)


if __name__ == "__main__":
    main()
