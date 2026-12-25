"""The Mac Studio's own signed-in Google Drive, as a folder: nothing to sign in to and no key.

find: prints the backup folder in Drive, and fails when it isn't there. It is never made here: a folder that is missing
      means Drive is signed out or somebody moved it, and a new one would hide that.
save: copies one locked backup from a folder on the Mac into Drive's folder. One that is there already stays as it is,
      and a half-saved one is taken out first: writing over a file keeps its old number, and waiting for that number
      would prove nothing.
wait: a file saved in that folder is only on this Mac until Drive has sent it. Waits until Drive has given every file of
      one backup its own number, and fails when it takes too long.
trim: takes out old backups. Only those Drive has sent count towards the number to keep, so nights when Drive was off
      never push out a good copy. Run it last, once the new copy was opened.

Usage: python3 scripts/backup_mount.py find <path inside Google Drive>
       python3 scripts/backup_mount.py save <from folder> <folder> <stamp>
       python3 scripts/backup_mount.py wait <folder> <stamp>
       python3 scripts/backup_mount.py trim <folder> <number to keep>"""

from __future__ import annotations

import glob
import os
import sys
import time
from pathlib import Path

from backup_drive import LocalDrive, apply_retention

MOUNTS = "/Users/*/Library/CloudStorage/GoogleDrive-*"  # no account name here: the repository is public
NUMBER = "com.google.drivefs.item-id#S"
NOT_SENT = b"local"  # how the number starts while the file is only on this Mac
SUFFIXES = (".dump.enc", ".dump.enc.sha256", ".manifest.json", ".manifest.json.sha256")
WAIT_SEC, PAUSE_SEC = 45 * 60, 15


class MountError(Exception):
    """Drive's folder isn't on this Mac, or Drive did not send a file."""


def find(inside: str, mounts: str = MOUNTS) -> Path:
    found = [Path(m) / inside for m in sorted(glob.glob(mounts)) if (Path(m) / inside).is_dir()]
    if len(found) != 1:
        raise MountError(f"expected one backup folder in Google Drive on this Mac, found {len(found)}")
    return found[0]


def is_sent(path: Path) -> bool:
    try:
        return not os.getxattr(path, NUMBER).startswith(NOT_SENT)
    except OSError:  # Drive hasn't looked at the file yet
        return False


def files_of(folder: Path, stamp: str) -> list[Path]:
    return [folder / f"horsegpt_app_{stamp}{suffix}" for suffix in SUFFIXES]


def whole(folder: Path, stamp: str) -> list[Path]:
    files = files_of(folder, stamp)
    if missing := [f.name for f in files if not f.is_file()]:
        raise MountError(f"not in {folder.name}: " + ", ".join(missing))
    return files


def save(source: Path, folder: Path, stamp: str) -> str:
    wanted, there = whole(source, stamp), [f for f in files_of(folder, stamp) if f.is_file()]
    if len(there) == len(wanted):
        return "was there already"
    for half in there:
        half.unlink()
    store = LocalDrive(folder)
    return "saved " + ", ".join(store.upload(f) for f in wanted)


def wait(folder: Path, stamp: str, limit: float = WAIT_SEC) -> list[str]:
    files = whole(folder, stamp)
    end = time.monotonic() + limit
    while left := [f.name for f in files if not is_sent(f)]:
        if time.monotonic() >= end:
            raise MountError("Google Drive has not sent: " + ", ".join(left))
        time.sleep(PAUSE_SEC)
    return [f.name for f in files]


class SentBackups(LocalDrive):
    """The folder as if it held only whole backups that Drive has sent, as they were at the start."""

    def __init__(self, root: Path) -> None:
        super().__init__(root)
        stamps = {p.name.removeprefix("horsegpt_app_").removesuffix(SUFFIXES[0])
                  for p in self.root.glob(f"horsegpt_app_*{SUFFIXES[0]}")}
        sent = [files for files in (files_of(self.root, s) for s in stamps) if all(map(is_sent, files))]
        self.names = sorted(f.name for files in sent for f in files)

    def list_names(self) -> list[str]:
        return self.names


def trim(folder: Path, keep: int) -> list[str]:
    if keep < 1:
        raise MountError("the number to keep must be at least 1")
    return apply_retention(SentBackups(folder), keep)


def main(args: list[str]) -> int:
    try:
        if len(args) == 2 and args[0] == "find":
            print(find(args[1]))
        elif len(args) == 4 and args[0] == "save":
            print(save(Path(args[1]), Path(args[2]), args[3]))
        elif len(args) == 3 and args[0] == "trim":
            print("taken out: " + (", ".join(trim(Path(args[1]), int(args[2]))) or "none"))
        elif len(args) == 3 and args[0] == "wait":
            print("in Google Drive: " + ", ".join(wait(Path(args[1]), args[2])))
        else:
            raise MountError("see the usage at the top of this file")
    except (MountError, ValueError, OSError) as err:
        print(err, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
