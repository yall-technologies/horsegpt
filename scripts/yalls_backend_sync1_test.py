#!/usr/bin/env python3
"""Unit tests for yalls-backend SYNC-1: files, undo, scan, match lists, guard target, pipeline apply.
Usage: python3 scripts/yalls_backend_sync1_test.py
Apply tests need DATABASE_URL for a throwaway local database (never live yalls-backend)."""
from __future__ import annotations

import importlib.util
import os
import subprocess
import sys
import unittest
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit

import yaml

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))


def _mod(name: str):
    spec = importlib.util.spec_from_file_location(name, HERE / f"{name}.py")
    if spec is None or spec.loader is None:
        raise RuntimeError(f"could not load scripts/{name}.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


db_apply = _mod("db_apply")
db_guard = _mod("db_guard")
sync1 = _mod("yalls_backend_sync1")

MATCH_FLOW = ROOT / ".github/workflows/yalls-backend-sync1.yml"
APPLY_FLOW = ROOT / ".github/workflows/yalls-backend-db-apply.yml"
HORSE_MATCH = ROOT / ".github/workflows/three-way-match.yml"
BASELINE = "20261220172600_yalls_backend_sync1_baseline.sql"
LIST_SQL = (
    "create schema if not exists supabase_migrations; "
    "create table if not exists supabase_migrations.schema_migrations "
    "(version text primary key, statements text[], name text);"
)


class Files(unittest.TestCase):
    def test_baseline_has_undo_and_passes_the_sql_scan(self) -> None:
        self.assertEqual(sync1.check_files(), [])
        path = sync1.MIG_DIR / BASELINE
        db_apply.refuse_destructive(path.name, db_apply.unwrap(path))
        self.assertTrue((sync1.UNDO_DIR / f"UNDO_{BASELINE}").is_file())

    def test_horsegpt_still_has_28_migration_files(self) -> None:
        names = sorted(p.name for p in (ROOT / "web/supabase/migrations").glob("*.sql"))
        self.assertEqual(len(names), 28)

    def test_match_lists_detects_drift(self) -> None:
        self.assertEqual(sync1.match_lists(["20261220172600"], ["20261220172600"]), [])
        miss = sync1.match_lists(["20261220172600"], [])
        self.assertTrue(miss and "not applied" in miss[0])

    def test_check_command_exits_zero(self) -> None:
        run = subprocess.run([sys.executable, str(HERE / "yalls_backend_sync1.py"), "check"],
                             cwd=ROOT, capture_output=True, text=True)
        self.assertEqual(run.returncode, 0, run.stdout + run.stderr)

    def test_match_without_secret_skips_live_and_keeps_file_checks(self) -> None:
        env = {k: v for k, v in os.environ.items() if k != "YALLS_BACKEND_DB_URL_READONLY"}
        run = subprocess.run([sys.executable, str(HERE / "yalls_backend_sync1.py"), "match"],
                             cwd=ROOT, capture_output=True, text=True, env=env)
        self.assertEqual(run.returncode, 0, run.stdout + run.stderr)
        self.assertIn("live list check skipped", run.stdout)

    def test_match_with_bad_secret_fails_closed(self) -> None:
        env = {**os.environ, "YALLS_BACKEND_DB_URL_READONLY": "postgresql://127.0.0.1:1/none"}
        run = subprocess.run([sys.executable, str(HERE / "yalls_backend_sync1.py"), "match"],
                             cwd=ROOT, capture_output=True, text=True, env=env)
        self.assertEqual(run.returncode, 1)
        self.assertIn("cannot be read", run.stdout)


class GuardAndApply(unittest.TestCase):
    def test_guard_reads_the_yalls_backend_bundle(self) -> None:
        env = {
            "DB_OWNER": "yall-technologies", "GITHUB_EVENT_NAME": "workflow_dispatch",
            "GITHUB_REF": "refs/heads/main", "GITHUB_ACTOR": "yall-technologies",
            "GITHUB_TRIGGERING_ACTOR": "yall-technologies", "BUNDLE": "20261220_yalls_backend_sync1",
            "CONFIRM": "APPLY 20261220_yalls_backend_sync1", "SOURCE_REF": "main",
            "BUNDLE_DIR": str(ROOT / "web/supabase/results/bundles"),
        }
        self.assertEqual(db_guard.main(env), 0)
        self.assertEqual(
            db_guard.bundle_versions(ROOT / "web/supabase/results/bundles",
                                     "20261220_yalls_backend_sync1", "feat/e-0-01-sync1-yalls-backend"),
            [BASELINE],
        )

    def test_apply_target_defaults_to_results_folders(self) -> None:
        env = {k: v for k, v in os.environ.items() if k not in ("MIG_DIR", "UNDO_DIR")}
        code = (
            "import os, sys; sys.path.insert(0, 'scripts'); import db_apply; "
            "db_apply.configure_target('yalls-backend'); "
            "print(db_apply.MIG_DIR); print(db_apply.UNDO_DIR)"
        )
        run = subprocess.run([sys.executable, "-c", code], cwd=ROOT, capture_output=True, text=True, env=env)
        self.assertEqual(run.returncode, 0, run.stderr)
        self.assertIn("web/supabase/results/migrations", run.stdout)
        self.assertIn("web/supabase/results/undo", run.stdout)

    def test_horsegpt_apply_defaults_are_unchanged(self) -> None:
        env = {k: v for k, v in os.environ.items() if k not in ("MIG_DIR", "UNDO_DIR", "DB_TARGET")}
        code = (
            "import sys; sys.path.insert(0, 'scripts'); import db_apply; "
            "db_apply.configure_target('horsegpt'); print(db_apply.MIG_DIR)"
        )
        run = subprocess.run([sys.executable, "-c", code], cwd=ROOT, capture_output=True, text=True, env=env)
        self.assertEqual(run.returncode, 0, run.stderr)
        self.assertIn("web/supabase/migrations", run.stdout)
        self.assertNotIn("results", run.stdout)


class Workflows(unittest.TestCase):
    def test_match_workflow_uses_only_the_yalls_backend_readonly_secret(self) -> None:
        text = MATCH_FLOW.read_text()
        self.assertIn("YALLS_BACKEND_DB_URL_READONLY", text)
        self.assertNotIn("secrets.SUPABASE_DB_URL", text)
        self.assertNotIn("VERCEL_TOKEN", text)
        self.assertNotIn("three_way_match.py", text)
        horse = HORSE_MATCH.read_text()
        self.assertIn("SUPABASE_DB_URL_READONLY", horse)
        self.assertNotIn("YALLS_BACKEND", horse)

    def test_apply_workflow_is_hand_started_and_guards_before_secrets(self) -> None:
        flow = yaml.safe_load(APPLY_FLOW.read_text())
        self.assertEqual(list(flow[True]), ["workflow_dispatch"])
        self.assertEqual(flow["env"]["DB_TARGET"], "yalls-backend")
        self.assertNotIn("secrets.SUPABASE_DB_URL", APPLY_FLOW.read_text())
        for name, job in flow["jobs"].items():
            steps = [yaml.safe_dump(s) for s in job["steps"]]
            secret_at = [i for i, s in enumerate(steps) if "secrets." in s]
            if not secret_at:
                continue
            guard_at = [i for i, s in enumerate(steps) if "scripts/db_guard.py" in s]
            self.assertTrue(guard_at, name)
            self.assertLess(guard_at[0], secret_at[0], name)


def local_admin_url() -> str:
    url = os.environ.get("DATABASE_URL", "")
    host = urlsplit(url).hostname or ""
    return url if host in ("localhost", "127.0.0.1") else ""


@unittest.skipUnless(local_admin_url(), "local DATABASE_URL needed for throwaway apply")
class ApplyRoundTrip(unittest.TestCase):
    def setUp(self) -> None:
        admin = local_admin_url()
        self.admin = admin
        self.url = urlunsplit(urlsplit(admin)._replace(path="/yalls_backend_sync1_test"))
        subprocess.run(["psql", admin, "-X", "-v", "ON_ERROR_STOP=1", "-c",
                        "drop database if exists yalls_backend_sync1_test"], check=True, capture_output=True)
        subprocess.run(["psql", admin, "-X", "-v", "ON_ERROR_STOP=1", "-c",
                        "create database yalls_backend_sync1_test"], check=True, capture_output=True)
        subprocess.run(["psql", self.url, "-X", "-v", "ON_ERROR_STOP=1", "-c", LIST_SQL],
                       check=True, capture_output=True)

    def tearDown(self) -> None:
        subprocess.run(["psql", self.admin, "-X", "-v", "ON_ERROR_STOP=1", "-c",
                        "drop database if exists yalls_backend_sync1_test"], check=False, capture_output=True)

    def apply(self, mode: str) -> subprocess.CompletedProcess:
        env = {k: v for k, v in os.environ.items() if k not in ("MIG_DIR", "UNDO_DIR")}
        env.update({"DB_URL": self.url, "EXPECTED": BASELINE, "DB_TARGET": "yalls-backend"})
        return subprocess.run(
            [sys.executable, str(HERE / "db_apply.py"), "--target", "yalls-backend", mode],
            cwd=ROOT, env=env, capture_output=True, text=True,
        )

    def listed(self) -> list[str]:
        out = subprocess.check_output(
            ["psql", self.url, "-X", "-At", "-c",
             "select version from supabase_migrations.schema_migrations order by 1"],
            text=True,
        )
        return [v for v in out.split() if v]

    def test_dry_run_then_apply_records_the_baseline(self) -> None:
        dry = self.apply("dry-run")
        self.assertEqual(dry.returncode, 0, dry.stderr)
        self.assertEqual(self.listed(), [])
        applied = self.apply("apply")
        self.assertEqual(applied.returncode, 0, applied.stderr)
        self.assertEqual(self.listed(), ["20261220172600"])
        undo = (sync1.UNDO_DIR / f"UNDO_{BASELINE}").read_text()
        subprocess.run(["psql", self.url, "-X", "-v", "ON_ERROR_STOP=1", "-c", undo],
                       check=True, capture_output=True)
        self.assertEqual(self.listed(), [])
        again = self.apply("apply")
        self.assertEqual(again.returncode, 0, again.stderr)
        self.assertEqual(self.listed(), ["20261220172600"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
