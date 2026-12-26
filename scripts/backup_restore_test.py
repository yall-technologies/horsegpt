#!/usr/bin/env python3
"""Restore a fixture dump into a separate local copy and assert the verification proof.

Uses local Postgres only. Never points RESTORE_DATABASE_URL at live Supabase.
"""

from __future__ import annotations

import json
import os
import subprocess
import tempfile
import unittest
from pathlib import Path
from urllib.parse import urlparse, urlunparse

import backup_drive
import backup_guard
import backup_manifest
import backup_pg
import backup_restore

REPO = Path(__file__).resolve().parents[1]
ADMIN = (os.environ.get("BACKUP_TEST_ADMIN_URL") or "").strip()
SRC_DB = "horsegpt_backup_src"
COPY_DB = "horsegpt_restore_copy"


def admin_url() -> str:
    if not ADMIN:
        raise RuntimeError("BACKUP_TEST_ADMIN_URL is missing; restore tests fail closed")
    parsed = urlparse(ADMIN)
    host = (parsed.hostname or "").lower()
    if host not in {"localhost", "127.0.0.1", "::1"}:
        raise RuntimeError("BACKUP_TEST_ADMIN_URL must be local; refusing to use a live database")
    return urlunparse(parsed._replace(path="/postgres"))


def db_url(name: str) -> str:
    parsed = urlparse(admin_url())
    return urlunparse(parsed._replace(path=f"/{name}"))


def psql(url: str, sql: str) -> None:
    subprocess.run(["psql", url, "-X", "-v", "ON_ERROR_STOP=1", "-c", sql],
                   check=True, capture_output=True, text=True)


def recreate(name: str) -> None:
    psql(admin_url(), f'drop database if exists "{name}"')
    psql(admin_url(), f'create database "{name}"')


class RestoreCopyTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        probe = subprocess.run(["psql", admin_url(), "-c", "select 1"], capture_output=True, text=True)
        if probe.returncode:
            raise RuntimeError("local Postgres is required for separate-copy restore tests")

    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.work = Path(self.tmp.name)
        recreate(SRC_DB)
        recreate(COPY_DB)
        src = db_url(SRC_DB)
        psql(src, "create schema horsegpt")
        psql(src, "create schema supabase_migrations")
        psql(src, "create table horsegpt.members (id uuid primary key, name text not null)")
        psql(src, "insert into horsegpt.members values "
             "(gen_random_uuid(), 'fixture-a'), (gen_random_uuid(), 'fixture-b')")
        psql(src, "create table supabase_migrations.schema_migrations (version text primary key, name text)")
        files = sorted((REPO / "web" / "supabase" / "migrations").glob("*.sql"))
        for path in files:
            subprocess.run(
                ["psql", src, "-X", "-v", "ON_ERROR_STOP=1",
                 "-v", f"version={path.name[:14]}", "-v", f"name={path.name}"],
                input="insert into supabase_migrations.schema_migrations(version, name) "
                "values (:'version', :'name');\n",
                check=True, capture_output=True, text=True,
            )
        self.dump = self.work / "horsegpt_app_20261220T020202Z.dump"
        dumped = backup_pg.run_pg("pg_dump", [src, "-Fc", "-f", str(self.dump)], mounts=[self.dump])
        if dumped.returncode:
            raise RuntimeError(dumped.stderr.strip() or "pg_dump failed")
        backup_manifest.write_sha256_sidecar(self.dump)
        self.env = {
            "HORSEGPT_BACKUP_DRIVE_LOCAL_DIR": str(self.work / "drive"),
            "BACKUP_ENCRYPTION_KEY": "restore-test-key",
            "BACKUP_RETENTION_KEEP": "3",
            "RESTORE_DATABASE_URL": db_url(COPY_DB),
        }
        backup_drive.sync_backup(self.dump, self.env)

    def tearDown(self) -> None:
        self.tmp.cleanup()
        psql(admin_url(), f'drop database if exists "{SRC_DB}"')
        psql(admin_url(), f'drop database if exists "{COPY_DB}"')

    def test_full_restore_into_separate_copy_writes_proof(self) -> None:
        proof_path = self.work / "proof.json"
        proof = backup_restore.restore_copy(
            stamp="20261220T020202Z",
            work_dir=self.work / "restore",
            restore_url=db_url(COPY_DB),
            env=self.env,
            proof_path=proof_path,
        )
        self.assertTrue(proof["restore_ok"])
        self.assertIn("horsegpt", proof["schemas"])
        self.assertEqual(proof["table_counts"]["horsegpt.members"], 2)
        self.assertEqual(proof["migration_rows"], proof["migration_files"])
        log = backup_restore.for_the_log(proof)
        self.assertNotIn("members", log)
        self.assertEqual(json.loads(log)["tables"], len(proof["table_counts"]))
        self.assertNotIn(str(self.work), log)
        saved = json.loads(proof_path.read_text())
        self.assertEqual(saved["dump_sha256"], backup_manifest.sha256_file(self.dump))
        live_members = subprocess.run(
            ["psql", db_url(SRC_DB), "-At", "-c", "select count(*) from horsegpt.members"],
            check=True, capture_output=True, text=True,
        ).stdout.strip()
        self.assertEqual(live_members, "2")

    def test_restore_refuses_production_url_before_touching_data(self) -> None:
        with self.assertRaises(backup_guard.RestoreRefused):
            backup_restore.restore_copy(
                stamp="20261220T020202Z",
                work_dir=self.work / "refuse",
                restore_url="postgresql://postgres:x@db.abcd.supabase.co:5432/postgres",
                env=self.env,
            )

    def test_checksum_mismatch_fails_verification(self) -> None:
        archive = self.work / "drive" / "horsegpt_app_20261220T020202Z.dump.enc"
        archive.write_bytes(archive.read_bytes() + b"x")
        with self.assertRaises((backup_manifest.ManifestError, backup_restore.RestoreError)):
            backup_restore.restore_copy(
                stamp="20261220T020202Z",
                work_dir=self.work / "bad",
                restore_url=db_url(COPY_DB),
                env=self.env,
            )


if __name__ == "__main__":
    unittest.main(verbosity=2)
