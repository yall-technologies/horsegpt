#!/usr/bin/env python3
"""Database pipeline guard (SYNC-1). Every db-apply job that can reach live runs this first.

Stands in for GitHub's "required reviewers" (a paid feature on private repos). It refuses unless:
  - the run was started by hand (workflow_dispatch) from main,
  - the account that started it, and the one re-running it, is the owner (DB_OWNER),
  - CONFIRM is typed exactly as "APPLY <bundle name>",
  - the bundle file web/supabase/bundles/<bundle>.yaml exists on the source branch, names itself, and lists files.
On success it prints the bundle's versions in order and, on GitHub, writes EXPECTED=<versions> to $GITHUB_ENV,
so db_apply.py only accepts exactly the files in the bundle that was typed.

  python3 scripts/db_guard.py      (reads GITHUB_* plus DB_OWNER, BUNDLE, CONFIRM, BUNDLE_DIR)"""
import os
import re
import sys
from pathlib import Path

NAME_RE = re.compile(r"^\d{8}_[a-z0-9_]+$")
SELF_RE = re.compile(r"^bundle:\s*(\S+)\s*$", re.MULTILINE)
FILE_RE = re.compile(r"^\s*-\s*file:\s*migrations/(\d{14})_[^/\s]+\.sql\s*$", re.MULTILINE)


class Refused(Exception):
    pass


def check_run(env: dict[str, str]) -> None:
    """Started by hand, from main, by the owner (and re-run, if at all, by the owner)."""
    owner = env.get("DB_OWNER", "")
    if not owner:
        raise Refused("DB_OWNER is not set")
    if env.get("GITHUB_EVENT_NAME") != "workflow_dispatch":
        raise Refused("this pipeline only runs when started by hand")
    if env.get("GITHUB_REF") != "refs/heads/main":
        raise Refused(f"start this workflow from main (got {env.get('GITHUB_REF') or 'nothing'})")
    for key in ("GITHUB_ACTOR", "GITHUB_TRIGGERING_ACTOR"):
        who = env.get(key, "")
        if who != owner:
            raise Refused(f"only {owner} may run this ({key} is {who or 'nobody'})")


def check_confirm(bundle: str, confirm: str) -> None:
    if not NAME_RE.match(bundle):
        raise Refused(f"bundle name '{bundle}' is not a bundle name like 20261219_phase2_held")
    if confirm != f"APPLY {bundle}":
        raise Refused(f"confirmation must be typed exactly: APPLY {bundle}")


def bundle_versions(bundle_dir: Path, bundle: str) -> list[str]:
    path = bundle_dir / f"{bundle}.yaml"
    if not path.is_file():
        raise Refused(f"no bundle file {path} on the source branch")
    text = path.read_text()
    named = SELF_RE.search(text)
    if not named or named.group(1) != bundle:
        raise Refused(f"{path.name} does not name itself 'bundle: {bundle}'")
    versions = FILE_RE.findall(text)
    if not versions:
        raise Refused(f"{path.name} lists no change files under apply_in_order")
    if versions != sorted(set(versions)):
        raise Refused(f"{path.name} lists files out of order or twice")
    return versions


def main(env: dict[str, str]) -> int:
    check_run(env)
    bundle, confirm = env.get("BUNDLE", "").strip(), env.get("CONFIRM", "").strip()
    check_confirm(bundle, confirm)
    versions = bundle_versions(Path(env.get("BUNDLE_DIR", "src/web/supabase/bundles")), bundle)
    print(f"GUARD OK: {env['GITHUB_ACTOR']} on main, bundle {bundle}: {', '.join(versions)}")
    out = env.get("GITHUB_ENV")
    if out:
        with open(out, "a", encoding="utf-8") as f:
            f.write(f"EXPECTED={','.join(versions)}\n")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main(dict(os.environ)))
    except Refused as e:
        print(f"REFUSED: {e}", file=sys.stderr)
        sys.exit(1)
