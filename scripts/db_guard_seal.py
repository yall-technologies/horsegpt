"""The seal of a database change: a fingerprint of the change file and of its undo, saved on live's list as it runs.
db_apply.py writes it in the same transaction as the change; three_way_match.py compares it with the files."""
import hashlib
import re
import subprocess
from pathlib import Path

SEALED_AFTER = "20261223084000"  # live's newest entry when sealing began; older files are held by frozen() instead
UNDO = "UNDO_"
NAME = re.compile(r"^(\d{14})_.+\.sql$")


def git(*args: str) -> str:
    return subprocess.check_output(["git", *args], text=True, stderr=subprocess.STDOUT)


def fingerprint(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest() if path.is_file() else "missing"


def seal(change: Path, undo_dir: Path) -> list[str]:
    return [f"change {fingerprint(change)}", f"undo {fingerprint(undo_dir / (UNDO + change.name))}"]


def by_version(folder: Path) -> tuple[dict[str, Path], list[str]]:
    """The change files by version, and every file the pipeline would not run under a version of its own."""
    found: dict[str, Path] = {}
    bad = []
    for path in sorted(folder.iterdir()):
        name = NAME.match(path.name)
        if not name:
            bad.append(f"{path.name} is not a change file name (14 digits, _, name, .sql), so it would never run")
        elif found.setdefault(name[1], path) != path:
            bad.append(f"{path.name} has the same version as {found[name[1]].name}")
    return found, bad


def unsealed(files: dict[str, Path], live: dict[str, str], undo_dir: Path) -> list[str]:
    """The live entries whose recorded seal isn't the seal of the files here."""
    out = []
    for version, recorded in live.items():
        if version <= SEALED_AFTER or version not in files:
            continue
        if not recorded:
            out.append(f"{files[version].name} is on live's list without a seal: the pipeline did not record it")
        elif recorded != ",".join(seal(files[version], undo_dir)):
            out.append(f"{files[version].name} or its undo is not the file that was run and recorded")
    return out


def frozen(base: str, *folders: str) -> list[str]:
    """Change files and undo files on the base branch that this branch edits, moves or removes."""
    try:
        start = git("merge-base", base, "HEAD").strip()
        touched = git("diff", "--name-only", "--no-renames", "--diff-filter=a", start, "--", *folders)
    except subprocess.CalledProcessError as err:
        return [f"can't compare the database files with {base}: {err.output.strip()[:200]}"]
    return [f"{name} already ran and can't change: write a new change file" for name in touched.splitlines()]


def backdated(base: str, files: dict[str, Path]) -> list[str]:
    """New change files dated before sealing began: nothing could show that they ran."""
    try:
        there = set(git("ls-tree", "-r", "--name-only", "-z", base, "--", *map(str, files.values())).split("\0"))
    except (subprocess.CalledProcessError, OSError) as err:
        return [f"can't list the change files of {base}: {err}"]
    return [f"{path.name} is new and dated {SEALED_AFTER} or earlier: give it a new version"
            for version, path in files.items() if version <= SEALED_AFTER and str(path) not in there]
