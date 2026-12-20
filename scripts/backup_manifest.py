"""SHA-256 manifests and retention metadata for HorseGPT database backup archives."""

from __future__ import annotations

import hashlib
import json
from datetime import UTC, datetime
from pathlib import Path

STAMP_FMT = "%Y%m%dT%H%M%SZ"
MANIFEST_VERSION = 1


class ManifestError(Exception):
    """The archive or its manifest is missing, unreadable, or does not match."""


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def write_sha256_sidecar(path: Path) -> Path:
    sidecar = path.with_name(path.name + ".sha256")
    sidecar.write_text(f"{sha256_file(path)}  {path.name}\n", encoding="utf-8")
    return sidecar


def read_sha256_sidecar(path: Path) -> str:
    sidecar = path.with_name(path.name + ".sha256")
    if sidecar.exists():
        line = sidecar.read_text(encoding="utf-8").strip().split()
        if not line:
            raise ManifestError(f"{sidecar.name} is empty")
        return line[0]
    raise ManifestError(f"missing SHA-256 sidecar for {path.name}")


def verify_sha256(path: Path, expected: str | None = None) -> str:
    if not path.is_file():
        raise ManifestError(f"missing archive {path}")
    actual = sha256_file(path)
    want = expected or read_sha256_sidecar(path)
    if actual != want:
        raise ManifestError(f"SHA-256 mismatch for {path.name}: got {actual}, expected {want}")
    return actual


def migration_file_count(migrations_dir: Path) -> int:
    if not migrations_dir.is_dir():
        raise ManifestError(f"migrations folder missing: {migrations_dir}")
    return len(list(migrations_dir.glob("*.sql")))


def build_manifest(
    *,
    dump_path: Path,
    archive_path: Path,
    stamp: str,
    retention_keep: int,
    encrypted: bool,
    migrations_dir: Path,
    source: str = "mac-studio-nightly",
) -> dict:
    dump_sha = verify_sha256(dump_path)
    archive_sha = sha256_file(archive_path)
    return {
        "manifest_version": MANIFEST_VERSION,
        "story": "S-0-02-02",
        "source": source,
        "stamp": stamp,
        "created_at": datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "dump_name": dump_path.name,
        "dump_sha256": dump_sha,
        "archive_name": archive_path.name,
        "archive_sha256": archive_sha,
        "encrypted": encrypted,
        "retention": {
            "keep": retention_keep,
            "stamp": stamp,
        },
        "migration_files": migration_file_count(migrations_dir),
    }


def write_manifest(path: Path, body: dict) -> Path:
    path.write_text(json.dumps(body, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    write_sha256_sidecar(path)
    return path


def load_manifest(path: Path) -> dict:
    if not path.is_file():
        raise ManifestError(f"missing manifest {path}")
    verify_sha256(path)
    body = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(body, dict):
        raise ManifestError("manifest is not an object")
    for key in ("dump_sha256", "archive_sha256", "archive_name", "stamp", "retention"):
        if key not in body:
            raise ManifestError(f"manifest missing {key}")
    return body


def dumps_newest_first(names: list[str], prefix: str = "horsegpt_app_") -> list[str]:
    stamps = []
    for name in names:
        if not name.startswith(prefix):
            continue
        stamps.append(name)
    return sorted(stamps, reverse=True)
