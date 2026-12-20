#!/usr/bin/env python3
"""Unit tests for backup manifests, Drive sync/retention, and missing-config refusal."""

from __future__ import annotations

import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import backup_crypto
import backup_drive
import backup_guard
import backup_manifest

REPO = Path(__file__).resolve().parents[1]
MIGRATIONS = REPO / "web" / "supabase" / "migrations"


class ManifestTests(unittest.TestCase):
    def test_sha256_sidecar_round_trip(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            dump = Path(tmp) / "horsegpt_app_20261220T000000Z.dump"
            dump.write_bytes(b"fixture-dump")
            backup_manifest.write_sha256_sidecar(dump)
            self.assertEqual(backup_manifest.verify_sha256(dump), backup_manifest.sha256_file(dump))

    def test_sha256_mismatch_fails_closed(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            dump = Path(tmp) / "horsegpt_app_20261220T000000Z.dump"
            dump.write_bytes(b"fixture-dump")
            backup_manifest.write_sha256_sidecar(dump)
            dump.write_bytes(b"tampered")
            with self.assertRaises(backup_manifest.ManifestError):
                backup_manifest.verify_sha256(dump)

    def test_manifest_records_retention_and_live_migration_file_count(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            dump = Path(tmp) / "horsegpt_app_20261220T000000Z.dump"
            archive = Path(tmp) / "horsegpt_app_20261220T000000Z.dump.enc"
            dump.write_bytes(b"plain")
            archive.write_bytes(b"cipher")
            backup_manifest.write_sha256_sidecar(dump)
            body = backup_manifest.build_manifest(
                dump_path=dump, archive_path=archive, stamp="20261220T000000Z",
                retention_keep=7, encrypted=True, migrations_dir=MIGRATIONS,
            )
            path = Path(tmp) / "horsegpt_app_20261220T000000Z.manifest.json"
            backup_manifest.write_manifest(path, body)
            loaded = backup_manifest.load_manifest(path)
            self.assertEqual(loaded["retention"]["keep"], 7)
            self.assertEqual(loaded["migration_files"], backup_manifest.migration_file_count(MIGRATIONS))
            self.assertGreater(loaded["migration_files"], 0)
            self.assertNotEqual(loaded["migration_files"], 0)


class DriveTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.dump = self.root / "horsegpt_app_20261220T010101Z.dump"
        self.dump.write_bytes(b"nightly-dump-bytes")
        backup_manifest.write_sha256_sidecar(self.dump)
        self.drive = self.root / "drive"
        self.env = {
            "HORSEGPT_BACKUP_DRIVE_LOCAL_DIR": str(self.drive),
            "BACKUP_ENCRYPTION_KEY": "unit-test-key",
            "BACKUP_RETENTION_KEEP": "2",
        }

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def test_missing_drive_config_fails_closed(self) -> None:
        with self.assertRaises(backup_drive.DriveError):
            backup_drive.store_from_env({})

    def test_refresh_token_path_builds_drive_store(self) -> None:
        env = {
            "HORSEGPT_BACKUP_DRIVE_FOLDER_ID": "folder-1",
            "GOOGLE_DRIVE_CLIENT_ID": "client-id",
            "GOOGLE_DRIVE_CLIENT_SECRET": "client-secret",
            "GOOGLE_DRIVE_REFRESH_TOKEN": "refresh-token",
        }
        with patch.object(backup_drive, "refresh_access_token", return_value="fresh-access") as refresh:
            store = backup_drive.store_from_env(env)
        refresh.assert_called_once_with(env)
        self.assertIsInstance(store, backup_drive.GoogleDrive)
        self.assertEqual(store.token, "fresh-access")
        self.assertEqual(store.folder_id, "folder-1")

    def test_direct_access_token_still_works(self) -> None:
        store = backup_drive.store_from_env({
            "HORSEGPT_BACKUP_DRIVE_FOLDER_ID": "folder-1",
            "GOOGLE_DRIVE_ACCESS_TOKEN": "direct-access",
        })
        self.assertIsInstance(store, backup_drive.GoogleDrive)
        self.assertEqual(store.token, "direct-access")

    def test_partial_refresh_config_fails_closed(self) -> None:
        with self.assertRaises(backup_drive.DriveError) as caught:
            backup_drive.store_from_env({
                "HORSEGPT_BACKUP_DRIVE_FOLDER_ID": "folder-1",
                "GOOGLE_DRIVE_CLIENT_ID": "client-id",
            })
        self.assertNotIn("client-id", str(caught.exception))
        self.assertNotIn("refresh-token", str(caught.exception))

    def test_missing_encryption_key_fails_closed(self) -> None:
        env = dict(self.env)
        env.pop("BACKUP_ENCRYPTION_KEY")
        with self.assertRaises(backup_crypto.CryptoError):
            backup_drive.sync_backup(self.dump, env)

    def test_upload_writes_encrypted_archive_and_manifest(self) -> None:
        result = backup_drive.sync_backup(self.dump, self.env)
        names = set(backup_drive.LocalDrive(self.drive).list_names())
        self.assertIn("horsegpt_app_20261220T010101Z.dump.enc", names)
        self.assertIn("horsegpt_app_20261220T010101Z.manifest.json", names)
        self.assertTrue(result["archive_sha256"])
        manifest = json.loads((self.drive / "horsegpt_app_20261220T010101Z.manifest.json").read_text())
        self.assertEqual(manifest["dump_sha256"], backup_manifest.sha256_file(self.dump))
        self.assertTrue(manifest["encrypted"])

    def test_retention_keeps_newest_archives_only(self) -> None:
        store = backup_drive.LocalDrive(self.drive)
        for stamp in ("20261218T000000Z", "20261219T000000Z", "20261220T000000Z"):
            for suffix in (".dump.enc", ".dump.enc.sha256", ".manifest.json", ".manifest.json.sha256"):
                path = self.root / f"horsegpt_app_{stamp}{suffix}"
                path.write_text(stamp, encoding="utf-8")
                store.upload(path)
        removed = backup_drive.apply_retention(store, 2)
        names = store.list_names()
        self.assertTrue(any("20261218T000000Z" in item for item in removed))
        self.assertFalse(any("20261218T000000Z" in name for name in names))
        self.assertTrue(any("20261220T000000Z" in name for name in names))
        self.assertTrue(any("20261219T000000Z" in name for name in names))


class GuardTests(unittest.TestCase):
    def test_refuses_supabase_production_url(self) -> None:
        with self.assertRaises(backup_guard.RestoreRefused):
            backup_guard.require_isolated_restore_url(
                "postgresql://postgres:secret@db.example.supabase.co:5432/postgres",
                {},
            )

    def test_refuses_url_that_matches_live_secret(self) -> None:
        live = "postgresql://owner:x@db.livehost.example:5432/postgres"
        with self.assertRaises(backup_guard.RestoreRefused):
            backup_guard.require_isolated_restore_url(live, {"SUPABASE_DB_URL": live})

    def test_refuses_missing_restore_url(self) -> None:
        with self.assertRaises(backup_guard.RestoreRefused):
            backup_guard.require_isolated_restore_url("", {})

    def test_allows_named_local_copy(self) -> None:
        url = "postgresql://postgres@127.0.0.1:5432/horsegpt_restore_copy"
        self.assertEqual(backup_guard.require_isolated_restore_url(url, {}), url)

    def test_refuses_default_postgres_database_name(self) -> None:
        with self.assertRaises(backup_guard.RestoreRefused):
            backup_guard.require_isolated_restore_url(
                "postgresql://postgres@127.0.0.1:5432/postgres", {}
            )


if __name__ == "__main__":
    os.chdir(REPO)
    unittest.main(verbosity=2)
