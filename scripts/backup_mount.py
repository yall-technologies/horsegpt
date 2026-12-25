"""The Mac Studio's own signed-in Google Drive, as a folder: nothing to sign in to and no key.

find: prints the backup folder in Drive, and fails when it isn't there. It is never made here: a folder that is missing
      means Drive is signed out or somebody moved it, and a new one would hide that.
wait: a file saved in that folder is only on this Mac until Drive has sent it. Waits until Drive has given every file of
      one backup its own number, and fails when it takes too long.

Usage: python3 scripts/backup_mount.py find <path inside Google Drive>
       python3 scripts/backup_mount.py wait <folder> <stamp>"""

from __future__ import annotations

import glob
import os
import sys
import time
from pathlib import Path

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


def wait(folder: Path, stamp: str, limit: float = WAIT_SEC) -> list[str]:
    files = [folder / f"horsegpt_app_{stamp}{suffix}" for suffix in SUFFIXES]
    missing = [f.name for f in files if not f.is_file()]
    if missing:
        raise MountError("not in the Drive folder: " + ", ".join(missing))
    end = time.monotonic() + limit
    while left := [f.name for f in files if not is_sent(f)]:
        if time.monotonic() >= end:
            raise MountError("Google Drive has not sent: " + ", ".join(left))
        time.sleep(PAUSE_SEC)
    return [f.name for f in files]


def main(args: list[str]) -> int:
    try:
        if len(args) == 2 and args[0] == "find":
            print(find(args[1]))
        elif len(args) == 3 and args[0] == "wait":
            print("in Google Drive: " + ", ".join(wait(Path(args[1]), args[2])))
        else:
            raise MountError("use: find <path inside Google Drive>, or: wait <folder> <stamp>")
    except MountError as err:
        print(err, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
