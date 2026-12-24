"""The seal of a database change: a fingerprint of the change file and of its undo, saved on live's list as it runs.
db_apply.py writes it in the same transaction as the change; three_way_match.py compares it with the files."""
import hashlib
import subprocess
from pathlib import Path

SEALED_AFTER = "20261223084000"  # live's newest entry when sealing began; older files are held by frozen() instead
UNDO = "UNDO_"


def fingerprint(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest() if path.is_file() else "missing"


def seal(change: Path, undo_dir: Path) -> list[str]:
    return [f"change {fingerprint(change)}", f"undo {fingerprint(undo_dir / (UNDO + change.name))}"]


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
    def git(*args: str) -> str:
        return subprocess.check_output(["git", *args], text=True, stderr=subprocess.STDOUT)
    try:
        start = git("merge-base", base, "HEAD").strip()
        touched = git("diff", "--name-only", "--no-renames", "--diff-filter=a", start, "--", *folders)
    except subprocess.CalledProcessError as err:
        return [f"can't compare the database files with {base}: {err.output.strip()[:200]}"]
    return [f"{name} already ran and can't change: write a new change file" for name in touched.splitlines()]
