"""The whole results database, copied into the private bucket right before a repair of it (backend-apply.yml).

save:  a finished dump, with its checksum last: a copy that has it is whole. Then takes out copies past KEEP.
fetch: brings one back (the newest when no stamp is given) and checks it. pg_restore opens it.

Usage: python3 scripts/backend_backup.py save <dump file> <number to keep>
       python3 scripts/backend_backup.py fetch <folder> [stamp]"""

from __future__ import annotations

import hashlib
import sys
from pathlib import Path

from cloud_store import CloudError, CloudStore

FOLDER, PREFIX, LAST = "results-before", "yalls_backend_", ".dump.sha256"


def checksum(path: Path) -> str:
    with path.open("rb") as handle:
        return hashlib.file_digest(handle, "sha256").hexdigest()


def save(store: CloudStore, dump: Path, keep: int) -> list[str]:
    proof = dump.with_name(f"{dump.name}.sha256")
    proof.write_text(f"{checksum(dump)}  {dump.name}\n")
    store.put(dump)
    store.put(proof)
    return store.trim(keep)


def fetch(store: CloudStore, folder: Path, stamp: str = "") -> Path:
    folder.mkdir(parents=True, exist_ok=True)
    whole = sorted(n for n in store.parts() if n.startswith(PREFIX + stamp) and n.endswith(LAST))
    if not whole:
        raise CloudError("no whole copy in the cloud folder")
    proof = store.get(whole[-1], folder)
    dump = store.get(whole[-1].removesuffix(".sha256"), folder)
    if proof.read_text().split()[0] != checksum(dump):
        raise CloudError(f"{dump.name} is not the file that was saved")
    return dump


def main(args: list[str]) -> int:
    try:
        match args:
            case ["save", dump, keep] if keep.isdigit():
                gone = save(CloudStore(FOLDER), Path(dump), int(keep))
                print(f"saved: {Path(dump).name}; old files taken out: {len(gone)}")
            case ["fetch", folder, *stamp] if len(stamp) < 2:
                print(fetch(CloudStore(FOLDER), Path(folder), *stamp))
            case _:
                raise CloudError("see the usage at the top of this file")
    except (CloudError, OSError) as err:
        print(err, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
