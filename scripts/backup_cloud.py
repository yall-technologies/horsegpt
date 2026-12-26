"""Locked backups in the private cloud folder: saved by one computer, opened by any other.

save:  one locked backup from a folder here. Each file is brought back once and compared. The
       manifest's check file goes last: a backup that has it is whole.
fetch: brings one back (the newest whole one when no stamp is given) and prints its stamp. backup_restore.py opens it.
notes: what a step complained about, locked like the backup: a restore's complaint can quote a member's row. The job's
       computer is gone afterwards and its log is public, so it is kept there. Without the key nothing is sent.
trim:  keeps the backups of the newest days. The function never leaves fewer days than its own least number.

Usage: python3 scripts/backup_cloud.py save <cloud folder> <folder> <stamp>
       python3 scripts/backup_cloud.py fetch <cloud folder> <folder> [stamp]
       python3 scripts/backup_cloud.py notes <cloud folder> <folder> <stamp>
       python3 scripts/backup_cloud.py trim <cloud folder> <days to keep>"""

from __future__ import annotations

import sys
import tempfile
from pathlib import Path

from backup_crypto import CryptoError, encrypt_file, key_from_env
from backup_mount import SUFFIXES, MountError, files_of, whole
from cloud_store import CloudError, CloudStore

NOTES = (".errors.txt", ".restore_log.txt", ".count_diff.txt")
PREFIX, LAST = "horsegpt_app_", SUFFIXES[-1]


def save(store: CloudStore, folder: Path, stamp: str) -> None:
    for path in whole(folder, stamp):
        store.put_and_check(path)


def newest(names: list[str]) -> str:
    stamps = sorted(n.removeprefix(PREFIX).removesuffix(LAST) for n in names if n.endswith(LAST))
    if not stamps:
        raise CloudError("no whole backup in the cloud folder")
    return stamps[-1]


def fetch(store: CloudStore, folder: Path, stamp: str = "") -> str:
    folder.mkdir(parents=True, exist_ok=True)
    stamp = stamp or newest(list(store.parts()))
    for path in files_of(folder, stamp):
        store.get(path.name, folder)
    return stamp


def notes(store: CloudStore, folder: Path, stamp: str) -> int:
    found = [p for p in (folder / f"{PREFIX}{stamp}{end}" for end in NOTES) if p.is_file() and p.stat().st_size]
    if not found:
        return 0
    key = key_from_env()
    with tempfile.TemporaryDirectory() as tmp:
        for path in found:
            store.put(encrypt_file(path, Path(tmp) / f"{path.name}.enc", key))
    return len(found)


def main(args: list[str]) -> int:
    try:
        match args:
            case ["save", where, folder, stamp]:
                save(CloudStore(where), Path(folder), stamp)
                print(f"saved in the cloud: {stamp}")
            case ["fetch", where, folder, *stamp] if len(stamp) < 2:
                print(fetch(CloudStore(where), Path(folder), *stamp))
            case ["notes", where, folder, stamp]:
                print(f"notes kept: {notes(CloudStore(where), Path(folder), stamp)}")
            case ["trim", where, keep]:
                print(f"old files taken out: {len(CloudStore(where).trim(int(keep)))}")
            case _:
                raise CloudError("see the usage at the top of this file")
    except (CloudError, CryptoError, MountError, ValueError, OSError) as err:
        print(err, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
