"""The apps' own settings files (web/src/apps/<app>/manifest.json), for the Python checks. The site reads the lists that
web/scripts/apps-registry makes from the same files. Git leaves the made lists out, so a check that needs them makes
them first (make)."""

import json
import os
import re
import subprocess
import sys
from pathlib import Path

# In CI the base branch's copy of a check runs against the PR checkout named by PLAYBOOK_ROOT.
ROOT = Path(os.environ.get("PLAYBOOK_ROOT") or Path(__file__).resolve().parents[2]).resolve()
WEB = ROOT / "web"
APPS = "src/apps"
MAKER = "scripts/apps-registry/make.mjs"
MADE_POLICY = "src/core/registry/generated/policy.ts"
# The files the site's code asks for its settings and switches, and what each must pass on from the made list.
FRONT = {
    "settings": ("src/core/policy/settings.ts", "SETTINGS"),
    "switches": ("src/core/policy/switches.ts", "SWITCHES"),
}
PASSED_ON = re.compile(r'^export \{ ([\w, ]+) \} from "\.\./registry/generated/policy\.ts";$', re.M)


def _once(pairs: list[tuple[str, object]]) -> dict:
    """An object whose every name is there once; JSON would silently keep the last of two."""
    out: dict = {}
    for name, value in pairs:
        if name in out:
            raise ValueError(f'"{name}" is listed twice')
        out[name] = value
    return out


def manifests(web: Path = WEB) -> dict[str, dict]:
    """Every app's manifest, by app."""
    out = {}
    for file in sorted((web / APPS).glob("*/manifest.json")):
        try:
            out[file.parent.name] = json.loads(file.read_text(), object_pairs_hook=_once)
        except ValueError as e:
            raise ValueError(f"{file.relative_to(web)}: {e}") from None
    return out


def left_from(base: str) -> str:
    """The commit where this branch left the base, so that work merged there since doesn't count as missing here."""
    fork = subprocess.run(["git", "merge-base", base, "HEAD"], cwd=ROOT, capture_output=True, text=True, check=False)
    return fork.stdout.strip() or base


def manifests_at(ref: str) -> dict[str, dict] | None:
    """Every app's manifest as it is at a commit or branch, by app. None when git doesn't know that commit."""
    listed = subprocess.run(["git", "ls-tree", "-r", "--name-only", ref, "--", f"web/{APPS}"], cwd=ROOT,
                            capture_output=True, text=True, check=False)
    if listed.returncode != 0:
        return None
    files = [f for f in listed.stdout.splitlines() if re.fullmatch(rf"web/{APPS}/[^/]+/manifest\.json", f)]
    show = ["git", "show"]
    return {f.split("/")[-2]: json.loads(subprocess.run([*show, f"{ref}:{f}"], cwd=ROOT, capture_output=True, text=True,
                                                        check=True).stdout) for f in files}


def rules(name: str, web: Path = WEB) -> dict[str, dict]:
    """All settings, or all switches, the site really reads: none when its front file doesn't pass the made list on."""
    front, wanted = FRONT[name]
    names = {n.strip() for line in PASSED_ON.findall((web / front).read_text()) for n in line.split(",")}
    if wanted not in names:
        return {}
    out: dict[str, dict] = {}
    for app, manifest in manifests(web).items():
        for key, spec in manifest.get(name, {}).items():
            if key in out:
                raise ValueError(f"{name} {key} is in two apps' files, one of them {APPS}/{app}")
            out[key] = spec
    return out


def has_apps(web: Path = WEB) -> bool:
    """False on a checkout from before the apps had their own manifests. The folder alone says nothing: an app's
    database parts (database.json) live there too."""
    return any((web / APPS).glob("*/manifest.json"))


def make(web: Path = WEB) -> None:
    """Makes the joined lists, so a check reads what the site reads. Stops the check when the apps' files are wrong."""
    if not has_apps(web):
        return  # their lists are ordinary files there
    run = subprocess.run(["node", MAKER], cwd=web, capture_output=True, text=True, check=False)
    if run.returncode != 0:
        sys.exit(run.stderr.strip() or f"{MAKER} failed")
