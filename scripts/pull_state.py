"""Part-done results pulls, kept in the cloud between two runs: each run gets a new, empty computer.

take: puts what the last run left in the folder. Nothing there is normal: every pull was finished.
keep: saves what this run leaves. An empty folder clears the saved one, so a finished pull never comes back.

Usage: python3 scripts/pull_state.py take <folder>
       python3 scripts/pull_state.py keep <folder>"""

from __future__ import annotations

import sys
import tarfile
import tempfile
from pathlib import Path

from cloud_store import CloudError, CloudStore

FOLDER, NAME = "pulls", "state.tar.gz"


def take(store: CloudStore, folder: Path) -> int:
    folder.mkdir(parents=True, exist_ok=True)
    if NAME not in store.parts():
        return 0
    with tempfile.TemporaryDirectory() as tmp, tarfile.open(store.get(NAME, Path(tmp))) as saved:
        saved.extractall(folder, filter="data")
    return len(list(folder.iterdir()))


def keep(store: CloudStore, folder: Path) -> int:
    files = sorted(folder.iterdir()) if folder.is_dir() else []
    with tempfile.TemporaryDirectory() as tmp:
        packed = Path(tmp) / NAME
        with tarfile.open(packed, "w:gz") as out:
            for path in files:
                out.add(path, path.name)
        store.remove(NAME)  # a shorter one would leave old parts behind
        if files:
            store.put(packed)
    return len(files)


def main(args: list[str]) -> int:
    try:
        match args:
            case ["take", folder]:
                print(f"part-done files brought back: {take(CloudStore(FOLDER), Path(folder))}")
            case ["keep", folder]:
                print(f"part-done files kept: {keep(CloudStore(FOLDER), Path(folder))}")
            case _:
                raise CloudError("see the usage at the top of this file")
    except (CloudError, OSError, tarfile.TarError) as err:
        print(err, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
