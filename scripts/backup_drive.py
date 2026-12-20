"""Upload checksummed HorseGPT backups to Drive (or a local Drive stand-in) and apply retention.

Live uploads need HORSEGPT_BACKUP_DRIVE_FOLDER_ID plus either GOOGLE_DRIVE_ACCESS_TOKEN
or the refresh-token trio GOOGLE_DRIVE_CLIENT_ID, GOOGLE_DRIVE_CLIENT_SECRET and
GOOGLE_DRIVE_REFRESH_TOKEN. Tests use HORSEGPT_BACKUP_DRIVE_LOCAL_DIR. Missing config
fails closed. Tokens are never printed.
"""

from __future__ import annotations

import http.client
import json
import os
import urllib.parse
from pathlib import Path

from backup_crypto import encrypt_file, key_from_env
from backup_guard import RestoreRefused
from backup_manifest import (
    ManifestError,
    build_manifest,
    dumps_newest_first,
    load_manifest,
    sha256_file,
    verify_sha256,
    write_manifest,
    write_sha256_sidecar,
)

DRIVE_API = "https://www.googleapis.com/drive/v3"
UPLOAD_API = "https://www.googleapis.com/upload/drive/v3/files"
OAUTH_HOST = "oauth2.googleapis.com"
OAUTH_PATH = "/token"
REFRESH_KEYS = ("GOOGLE_DRIVE_CLIENT_ID", "GOOGLE_DRIVE_CLIENT_SECRET", "GOOGLE_DRIVE_REFRESH_TOKEN")


class DriveError(Exception):
    """Drive config is missing or the upload/list/delete call failed."""


class LocalDrive:
    def __init__(self, root: Path) -> None:
        self.root = root
        self.root.mkdir(parents=True, exist_ok=True)

    def upload(self, path: Path) -> str:
        dest = self.root / path.name
        dest.write_bytes(path.read_bytes())
        return dest.name

    def download(self, file_id: str, dest: Path) -> Path:
        src = self.root / file_id
        if not src.is_file():
            raise DriveError(f"local Drive stand-in missing {file_id}")
        dest.write_bytes(src.read_bytes())
        return dest

    def list_names(self) -> list[str]:
        return sorted(p.name for p in self.root.iterdir() if p.is_file())

    def delete(self, file_id: str) -> None:
        target = self.root / file_id
        if target.exists():
            target.unlink()


class GoogleDrive:
    def __init__(self, token: str, folder_id: str) -> None:
        self.token = token
        self.folder_id = folder_id

    def _request(self, url: str, method: str = "GET", data: bytes | None = None,
                 headers: dict[str, str] | None = None) -> bytes:
        parsed = urllib.parse.urlparse(url)
        if parsed.scheme != "https" or parsed.hostname != "www.googleapis.com":
            raise DriveError("Drive requests must use https://www.googleapis.com/")
        hdrs = {"Authorization": f"Bearer {self.token}"}
        if headers:
            hdrs.update(headers)
        path = parsed.path + (f"?{parsed.query}" if parsed.query else "")
        conn = http.client.HTTPSConnection("www.googleapis.com", timeout=120)
        status = 0
        raw = b""
        try:
            conn.request(method, path, body=data, headers=hdrs)
            resp = conn.getresponse()
            status = resp.status
            raw = resp.read()
        except OSError as err:
            raise DriveError(f"Drive {method} failed: {err}") from err
        finally:
            conn.close()
        if status >= 400:
            raise DriveError(f"Drive {method} failed: HTTP {status}")
        return raw

    def upload(self, path: Path) -> str:
        meta = json.dumps({"name": path.name, "parents": [self.folder_id]}).encode()
        boundary = "horsegptbackup"
        body = (
            f"--{boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n".encode()
            + meta
            + f"\r\n--{boundary}\r\nContent-Type: application/octet-stream\r\n\r\n".encode()
            + path.read_bytes()
            + f"\r\n--{boundary}--\r\n".encode()
        )
        raw = self._request(
            UPLOAD_API + "?uploadType=multipart&supportsAllDrives=true",
            method="POST",
            data=body,
            headers={"Content-Type": f"multipart/related; boundary={boundary}"},
        )
        file_id = json.loads(raw.decode()).get("id")
        if not file_id:
            raise DriveError("Drive upload returned no file id")
        return str(file_id)

    def download(self, file_id: str, dest: Path) -> Path:
        raw = self._request(f"{DRIVE_API}/files/{file_id}?alt=media&supportsAllDrives=true")
        dest.write_bytes(raw)
        return dest

    def list_files(self) -> list[dict]:
        query = urllib.parse.quote(f"'{self.folder_id}' in parents and trashed = false")
        raw = self._request(
            f"{DRIVE_API}/files?q={query}&fields=files(id,name)&pageSize=1000&supportsAllDrives=true"
            "&includeItemsFromAllDrives=true"
        )
        return list(json.loads(raw.decode()).get("files") or [])

    def list_names(self) -> list[str]:
        return [item["name"] for item in self.list_files()]

    def delete(self, file_id: str) -> None:
        self._request(f"{DRIVE_API}/files/{file_id}?supportsAllDrives=true", method="DELETE")

    def id_for(self, name: str) -> str | None:
        for item in self.list_files():
            if item.get("name") == name:
                return str(item["id"])
        return None


def refresh_access_token(env: dict[str, str]) -> str:
    body = urllib.parse.urlencode({
        "grant_type": "refresh_token",
        "client_id": env["GOOGLE_DRIVE_CLIENT_ID"],
        "client_secret": env["GOOGLE_DRIVE_CLIENT_SECRET"],
        "refresh_token": env["GOOGLE_DRIVE_REFRESH_TOKEN"],
    }).encode()
    conn = http.client.HTTPSConnection(OAUTH_HOST, timeout=60)
    status = 0
    raw = b""
    try:
        conn.request("POST", OAUTH_PATH, body=body,
                     headers={"Content-Type": "application/x-www-form-urlencoded"})
        resp = conn.getresponse()
        status = resp.status
        raw = resp.read()
    except OSError as err:
        raise DriveError(f"Drive token refresh failed: {err}") from err
    finally:
        conn.close()
    if status >= 400:
        raise DriveError(f"Drive token refresh failed: HTTP {status}")
    token = str(json.loads(raw.decode()).get("access_token") or "").strip()
    if not token:
        raise DriveError("Drive token refresh returned no access token")
    return token


def access_token_from_env(env: dict[str, str]) -> str:
    direct = (env.get("GOOGLE_DRIVE_ACCESS_TOKEN") or "").strip()
    if direct:
        return direct
    missing = [name for name in REFRESH_KEYS if not (env.get(name) or "").strip()]
    if missing:
        raise DriveError(
            "Drive auth missing: set GOOGLE_DRIVE_ACCESS_TOKEN or "
            "GOOGLE_DRIVE_CLIENT_ID, GOOGLE_DRIVE_CLIENT_SECRET and GOOGLE_DRIVE_REFRESH_TOKEN"
        )
    return refresh_access_token(env)


def store_from_env(env: dict[str, str] | None = None) -> LocalDrive | GoogleDrive:
    env = env if env is not None else dict(os.environ)
    local = (env.get("HORSEGPT_BACKUP_DRIVE_LOCAL_DIR") or "").strip()
    if local:
        return LocalDrive(Path(local))
    folder = (env.get("HORSEGPT_BACKUP_DRIVE_FOLDER_ID") or "").strip()
    if not folder:
        raise DriveError("HORSEGPT_BACKUP_DRIVE_FOLDER_ID is missing; Drive sync fails closed")
    return GoogleDrive(access_token_from_env(env), folder)


def retention_keep(env: dict[str, str]) -> int:
    raw = (env.get("BACKUP_RETENTION_KEEP") or "14").strip()
    try:
        keep = int(raw)
    except ValueError as err:
        raise DriveError("BACKUP_RETENTION_KEEP must be a whole number") from err
    if keep < 1:
        raise DriveError("BACKUP_RETENTION_KEEP must be at least 1")
    return keep


def apply_retention(store: LocalDrive | GoogleDrive, keep: int) -> list[str]:
    archives = dumps_newest_first([n for n in store.list_names() if n.endswith(".dump.enc")])
    removed: list[str] = []
    for name in archives[keep:]:
        stamp = name.removeprefix("horsegpt_app_").removesuffix(".dump.enc")
        victims = [name, f"horsegpt_app_{stamp}.manifest.json", f"horsegpt_app_{stamp}.manifest.json.sha256",
                   f"{name}.sha256"]
        for victim in victims:
            if isinstance(store, GoogleDrive):
                file_id = store.id_for(victim)
                if file_id:
                    store.delete(file_id)
                    removed.append(victim)
            elif victim in store.list_names():
                store.delete(victim)
                removed.append(victim)
    return removed


def latest_dump(backup_dir: Path) -> Path:
    dumps = sorted(backup_dir.glob("horsegpt_app_*.dump"))
    dumps = [p for p in dumps if not p.name.endswith(".dump.enc")]
    if not dumps:
        raise DriveError(f"no horsegpt_app_*.dump in {backup_dir}")
    return dumps[-1]


def sync_backup(dump_path: Path, env: dict[str, str] | None = None) -> dict:
    env = env if env is not None else dict(os.environ)
    if not dump_path.is_file():
        raise DriveError(f"backup dump missing: {dump_path}")
    sidecar = dump_path.with_name(dump_path.name + ".sha256")
    if not sidecar.exists():
        write_sha256_sidecar(dump_path)
    verify_sha256(dump_path)
    store = store_from_env(env)
    key = key_from_env(env)
    keep = retention_keep(env)
    stamp = dump_path.name.removeprefix("horsegpt_app_").removesuffix(".dump")
    archive = dump_path.with_name(f"horsegpt_app_{stamp}.dump.enc")
    encrypt_file(dump_path, archive, key)
    write_sha256_sidecar(archive)
    repo = Path(__file__).resolve().parents[1]
    manifest = build_manifest(
        dump_path=dump_path,
        archive_path=archive,
        stamp=stamp,
        retention_keep=keep,
        encrypted=True,
        migrations_dir=repo / "web" / "supabase" / "migrations",
    )
    manifest_path = dump_path.with_name(f"horsegpt_app_{stamp}.manifest.json")
    write_manifest(manifest_path, manifest)
    uploaded = {
        "archive": store.upload(archive),
        "archive_sha256": store.upload(archive.with_name(archive.name + ".sha256")),
        "manifest": store.upload(manifest_path),
        "manifest_sha256": store.upload(manifest_path.with_name(manifest_path.name + ".sha256")),
    }
    removed = apply_retention(store, keep)
    return {
        "stamp": stamp,
        "dump_sha256": manifest["dump_sha256"],
        "archive_sha256": sha256_file(archive),
        "uploaded": uploaded,
        "retention_keep": keep,
        "removed": removed,
        "manifest": str(manifest_path),
    }


def fetch_archive(stamp: str, dest_dir: Path, env: dict[str, str] | None = None) -> tuple[Path, Path]:
    env = env if env is not None else dict(os.environ)
    store = store_from_env(env)
    dest_dir.mkdir(parents=True, exist_ok=True)
    archive_name = f"horsegpt_app_{stamp}.dump.enc"
    manifest_name = f"horsegpt_app_{stamp}.manifest.json"
    if isinstance(store, GoogleDrive):
        archive_id, manifest_id = store.id_for(archive_name), store.id_for(manifest_name)
        if not archive_id or not manifest_id:
            raise DriveError(f"Drive folder is missing {archive_name} or {manifest_name}")
        archive = store.download(archive_id, dest_dir / archive_name)
        manifest = store.download(manifest_id, dest_dir / manifest_name)
        sha_id = store.id_for(manifest_name + ".sha256")
        if sha_id:
            store.download(sha_id, dest_dir / (manifest_name + ".sha256"))
        archive_sha_id = store.id_for(archive_name + ".sha256")
        if archive_sha_id:
            store.download(archive_sha_id, dest_dir / (archive_name + ".sha256"))
    else:
        archive = store.download(archive_name, dest_dir / archive_name)
        manifest = store.download(manifest_name, dest_dir / manifest_name)
        for extra in (archive_name + ".sha256", manifest_name + ".sha256"):
            if extra in store.list_names():
                store.download(extra, dest_dir / extra)
    load_manifest(manifest)
    verify_sha256(archive)
    return archive, manifest


def main() -> int:
    env = dict(os.environ)
    try:
        backup_raw = (env.get("BACKUP_DIR") or "").strip()
        dump_raw = (env.get("BACKUP_DUMP") or "").strip()
        if dump_raw:
            dump = Path(dump_raw)
        elif backup_raw:
            dump = latest_dump(Path(backup_raw).expanduser())
        else:
            raise DriveError("BACKUP_DIR or BACKUP_DUMP is missing; Drive sync fails closed")
        result = sync_backup(dump, env)
    except (DriveError, ManifestError, RestoreRefused, OSError) as err:
        print(f"drive backup sync failed: {err}")
        return 1
    print(json.dumps(result, indent=2, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
