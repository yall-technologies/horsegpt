#!/usr/bin/env python3
"""Database pipeline guard (SYNC-1). Every db-apply job that can reach live runs this first.

Stands in for GitHub's "required reviewers" (a paid feature on private repos). It refuses unless:
  - the run was started by hand (workflow_dispatch) from main,
  - the account that started it, and the one re-running it, is the owner (DB_OWNER),
  - CONFIRM is typed exactly as "APPLY <bundle name>",
  - SOURCE_REF is main or exactly the `branch:` the bundle file names,
  - the bundle file web/supabase/bundles/<bundle>.yaml exists on the source branch, names itself, and lists files.
    DB_TARGET=yalls-backend reads web/supabase/results/bundles instead, unless BUNDLE_DIR is set.
On success it prints the bundle's versions in order and, on GitHub, writes EXPECTED=<file names> to $GITHUB_ENV,
so db_apply.py only accepts exactly the files in the bundle that was typed.

  python3 scripts/db_guard.py      (reads GITHUB_* plus DB_OWNER, BUNDLE, CONFIRM, BUNDLE_DIR, SOURCE_REF, DB_TARGET)"""
import os
import re
import sys
from pathlib import Path

NAME_RE = re.compile(r"^\d{8}_[a-z0-9_]+$")
SELF_RE = re.compile(r"^bundle:\s*(\S+)\s*$", re.MULTILINE)
BRANCH_RE = re.compile(r"^branch:\s*(\S+)\s*$", re.MULTILINE)
FILE_RE = re.compile(r"^\s*-\s*file:\s*migrations/((\d{14})_[^/\s]+\.sql)\s*$", re.MULTILINE)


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


def check_source_ref(source_ref: str, bundle_text: str) -> None:
    """The change files may come from main, or from the one branch the bundle itself names (`branch:`)."""
    if source_ref == "main":
        return
    named = BRANCH_RE.search(bundle_text)
    if not source_ref or not named or named.group(1) != source_ref:
        named_branch = named.group(1) if named else "none named"
        raise Refused(
            f"source_ref '{source_ref}' must be main or the bundle's own branch: ({named_branch})"
        )


def bundle_versions(bundle_dir: Path, bundle: str, source_ref: str) -> list[str]:
    path = bundle_dir / f"{bundle}.yaml"
    if not path.is_file():
        raise Refused(f"no bundle file {path} on the source branch")
    text = path.read_text()
    check_source_ref(source_ref, text)
    named = SELF_RE.search(text)
    if not named or named.group(1) != bundle:
        raise Refused(f"{path.name} does not name itself 'bundle: {bundle}'")
    found = FILE_RE.findall(text)
    if not found:
        raise Refused(f"{path.name} lists no change files under apply_in_order")
    versions = [v for _, v in found]
    if versions != sorted(set(versions)):
        raise Refused(f"{path.name} lists files out of order or twice")
    # whole file names, so db_apply refuses a different file under a reviewed version
    return [name for name, _ in found]


def main(env: dict[str, str]) -> int:
    check_run(env)
    bundle, confirm = env.get("BUNDLE", "").strip(), env.get("CONFIRM", "").strip()
    check_confirm(bundle, confirm)
    default_bundles = (
        "src/web/supabase/results/bundles" if env.get("DB_TARGET") == "yalls-backend" else "src/web/supabase/bundles"
    )
    bundle_dir = Path(env.get("BUNDLE_DIR", default_bundles))
    source_ref = env.get("SOURCE_REF", "").strip()
    versions = bundle_versions(bundle_dir, bundle, source_ref)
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
