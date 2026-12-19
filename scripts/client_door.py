"""Client-door check: every mini-app's index.ts must be safe to import from a screen that runs on the phone.

Walks the import graph (from dependency-cruiser) starting at each web/src/features/<app>/index.ts and fails if it
reaches server-only code (the server-only package or next/headers). A server action file ("use server") is a hard
stop: the phone only gets a reference to it. Every file in features/<app>/actions/ must start with "use server"."""

import json
import subprocess
import sys
from pathlib import Path

WEB = Path(__file__).resolve().parents[1] / "web"
SERVER_ONLY = ("node_modules/server-only/", "node_modules/next/headers")


def is_server_action(path: str) -> bool:
    if not path.endswith((".ts", ".tsx")) or path.startswith("node_modules/"):
        return False
    lines = (WEB / path).read_text(errors="replace").lstrip().splitlines()
    return bool(lines) and lines[0].strip().rstrip(";") in ('"use server"', "'use server'")


def graph() -> dict[str, list[str]]:
    cmd = ["npx", "depcruise", "app", "components", "lib", "proxy.ts", "src", "--config", ".dependency-cruiser.cjs"]
    out = subprocess.run([*cmd, "--output-type", "json"], cwd=WEB, capture_output=True, text=True, check=False).stdout
    return {m["source"]: [d["resolved"] for d in m["dependencies"]] for m in json.loads(out)["modules"]}


def leak(start: str, deps: dict[str, list[str]]) -> list[str] | None:
    seen, stack = {start}, [[start]]
    while stack:
        path = stack.pop()
        for nxt in deps.get(path[-1], []):
            if nxt.startswith(SERVER_ONLY):
                return [*path, nxt]
            if nxt not in seen and not is_server_action(nxt):
                seen.add(nxt)
                stack.append([*path, nxt])
    return None


def main() -> int:
    deps, bad = graph(), 0
    for action in sorted(WEB.glob("src/features/*/actions/*.ts*")):
        if not is_server_action(str(action.relative_to(WEB))):
            print(f'{action.relative_to(WEB)}: actions/ files must start with "use server"')
            bad += 1
    for door in sorted(WEB.glob("src/features/*/index.ts")):
        found = leak(str(door.relative_to(WEB)), deps)
        if found:
            print("index.ts reaches server-only code:\n  " + "\n  -> ".join(found))
            bad += 1
    print(f"client doors: {bad} problem(s)")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
