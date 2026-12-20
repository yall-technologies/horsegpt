#!/usr/bin/env python3
"""Proves scripts/db_apply.py on a throwaway database (never live).
Usage: DATABASE_URL=postgres://... python3 scripts/db_apply_test.py
needs psql; creates and drops db_apply_test"""
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit

from db_apply_test_sql import (
    ADDITIVE_BODY,
    FOOL_BODY,
    FOOL_SETUP,
    ROUND16_ATTACKS,
    ROUND16_PROOF,
    ROUND16_SETUP,
    ROUND17_ATTACKS,
    ROUND17_SETUP,
    SIXTH_ATTACKS,
    SIXTH_PROOF,
    SIXTH_SETUP,
)

SCRIPT = Path(__file__).with_name("db_apply.py")
ADMIN_URL = os.environ["DATABASE_URL"]
TEST_URL = urlunsplit(urlsplit(ADMIN_URL)._replace(path="/db_apply_test"))
LIST_SQL = ("create schema supabase_migrations; create table supabase_migrations.schema_migrations "
            "(version text primary key, statements text[], name text);")


def sql(url: str, q: str) -> str:
    return subprocess.run(["psql", url, "-X", "-At", "-v", "ON_ERROR_STOP=1", "-c", q],
                          check=True, capture_output=True, text=True).stdout.strip()


class DbApply(unittest.TestCase):
    def setUp(self) -> None:
        sql(ADMIN_URL, "drop database if exists db_apply_test")
        sql(ADMIN_URL, "create database db_apply_test")
        sql(TEST_URL, LIST_SQL)
        self.tmp = tempfile.TemporaryDirectory()
        self.mig, self.undo = Path(self.tmp.name, "migrations"), Path(self.tmp.name, "undo")
        self.mig.mkdir()
        self.undo.mkdir()

    def tearDown(self) -> None:
        self.tmp.cleanup()
        sql(ADMIN_URL, "drop database if exists db_apply_test")

    def add(self, version: str, name: str, body: str, undo: bool = True) -> None:
        Path(self.mig, f"{version}_{name}.sql").write_text(body)
        if undo:
            Path(self.undo, f"UNDO_{version}_{name}.sql").write_text("-- undo\n")

    def run_mode(self, mode: str, expected: str) -> subprocess.CompletedProcess:
        # tests name versions; the pipeline wants whole file names
        names = {p.name[:14]: p.name for p in self.mig.iterdir()}
        expected = ",".join(names.get(v, v) for v in expected.split(",") if v)
        env = {
            **os.environ,
            "DB_URL": TEST_URL,
            "EXPECTED": expected,
            "MIG_DIR": str(self.mig),
            "UNDO_DIR": str(self.undo),
        }
        return subprocess.run([sys.executable, str(SCRIPT), mode], env=env, capture_output=True, text=True, check=False)

    def run_unscanned(self, mode: str, expected: str) -> subprocess.CompletedProcess:
        """The catalog check alone: the text scan is switched off here (test only).
        This proves the second layer by itself."""
        code = (
            f"import sys; sys.path.insert(0, {str(SCRIPT.parent)!r}); import db_apply; "
            f"db_apply.refuse_destructive = lambda *a: None; sys.exit(db_apply.main({mode!r}))"
        )
        names = {p.name[:14]: p.name for p in self.mig.iterdir()}
        env = {
            **os.environ,
            "DB_URL": TEST_URL,
            "EXPECTED": ",".join(names.get(v, v) for v in expected.split(",")),
            "MIG_DIR": str(self.mig),
            "UNDO_DIR": str(self.undo),
        }
        return subprocess.run([sys.executable, "-c", code], env=env, capture_output=True, text=True, check=False)

    def listed(self) -> list[str]:
        return sql(TEST_URL, "select version from supabase_migrations.schema_migrations order by 1").split()

    def two_files(self) -> None:
        self.add("20260101000000", "one", "create table public.t1 (id int);\n")
        self.add("20260101000001", "two", "insert into public.t1 values (1);\n")

    def test_plan_lists_pending_and_changes_nothing(self) -> None:
        self.two_files()
        r = self.run_mode("plan", "20260101000000,20260101000001")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("pending: 2", r.stdout)
        self.assertEqual(self.listed(), [])

    def test_refuses_a_list_that_is_not_the_approved_one(self) -> None:
        self.two_files()
        r = self.run_mode("apply", "20260101000000")
        self.assertEqual(r.returncode, 1)
        self.assertIn("approved list", r.stderr)
        self.assertEqual(self.listed(), [])

    def test_refuses_a_file_with_no_undo(self) -> None:
        self.add("20260101000000", "one", "select 1;\n", undo=False)
        r = self.run_mode("plan", "20260101000000")
        self.assertIn("no undo file", r.stderr)

    def test_refuses_transaction_control_inside_a_file(self) -> None:
        self.add("20260101000000", "one", "begin;\nselect 1;\ncommit;\nbegin;\nselect 2;\ncommit;\n")
        self.assertIn("controls transactions", self.run_mode("plan", "20260101000000").stderr)

    def test_a_file_wrapped_in_begin_commit_still_rolls_back_in_a_dry_run(self) -> None:
        self.add("20260101000000", "one", "-- note\nbegin;\ncreate table public.t1 (id int);\ncommit;\n")
        r = self.run_mode("dry-run", "20260101000000")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(sql(TEST_URL, "select to_regclass('public.t1') is null"), "t")
        self.assertEqual(self.run_mode("apply", "20260101000000").returncode, 0)
        self.assertEqual(self.listed(), ["20260101000000"])

    def test_refuses_live_entries_with_no_file(self) -> None:
        sql(TEST_URL, "insert into supabase_migrations.schema_migrations values ('20250101000000', '{}', 'gone')")
        self.two_files()
        self.assertIn("no file", self.run_mode("plan", "20260101000000,20260101000001").stderr)

    def test_refuses_files_older_than_the_newest_live_entry(self) -> None:
        self.two_files()
        self.add("20260102000000", "later", "select 1;\n")
        sql(TEST_URL, "insert into supabase_migrations.schema_migrations values ('20260102000000', '{}', 'later')")
        self.assertIn("renumber", self.run_mode("plan", "20260101000000,20260101000001").stderr)

    def test_dry_run_rolls_everything_back(self) -> None:
        self.two_files()
        r = self.run_mode("dry-run", "20260101000000,20260101000001")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("DRY RUN OK", r.stdout)
        self.assertEqual(self.listed(), [])
        self.assertEqual(sql(TEST_URL, "select to_regclass('public.t1') is null"), "t")

    def test_apply_runs_in_order_and_records_each(self) -> None:
        self.two_files()
        r = self.run_mode("apply", "20260101000000,20260101000001")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("LIST MATCHES FILES: 2 of 2", r.stdout)
        self.assertEqual(self.listed(), ["20260101000000", "20260101000001"])
        self.assertEqual(sql(TEST_URL, "select count(*) from public.t1"), "1")
        self.assertEqual(self.run_mode("apply", "").returncode, 0)  # a second run finds nothing to do

    def test_a_failing_file_leaves_no_trace_and_stops(self) -> None:
        self.two_files()
        self.add("20260101000002", "bad", "create table public.t2 (id int);\nselect * from public.no_such_table;\n")
        self.add("20260101000003", "after", "create table public.t3 (id int);\n")
        r = self.run_mode("apply", "20260101000000,20260101000001,20260101000002,20260101000003")
        self.assertEqual(r.returncode, 1)
        self.assertIn("no_such_table", r.stderr)
        self.assertEqual(self.listed(), ["20260101000000", "20260101000001"])
        gone = sql(TEST_URL, "select to_regclass('public.t2') is null and to_regclass('public.t3') is null")
        self.assertEqual(gone, "t")

    def test_dry_run_failure_changes_nothing(self) -> None:
        self.two_files()
        self.add("20260101000002", "bad", "select * from public.no_such_table;\n")
        r = self.run_mode("dry-run", "20260101000000,20260101000001,20260101000002")
        self.assertEqual(r.returncode, 1)
        self.assertEqual(self.listed(), [])
        self.assertEqual(sql(TEST_URL, "select to_regclass('public.t1') is null"), "t")

    def test_catalog_check_catches_a_drop_the_text_scan_cannot_see(self) -> None:
        self.add("20260101000000", "one", "create table public.t1 (id int);\n")
        self.assertEqual(self.run_mode("apply", "20260101000000").returncode, 0)
        self.add("20260101000001", "sneaky", "do $x$ begin execute 'dr' || 'op table public.t1'; end $x$;\n")
        for mode in ("dry-run", "apply"):
            r = self.run_unscanned(mode, "20260101000001")
            self.assertEqual(r.returncode, 1, mode)
            self.assertIn("DB_APPLY_REFUSED", r.stderr)
        self.assertEqual(self.listed(), ["20260101000000"])
        self.assertEqual(sql(TEST_URL, "select to_regclass('public.t1') is not null"), "t")

    def test_catalog_check_cannot_be_fooled_by_temp_views_or_search_path(self) -> None:
        sql(TEST_URL, FOOL_SETUP)
        self.add("20260101000000", "fool", FOOL_BODY)
        for mode in ("dry-run", "apply"):
            r = self.run_unscanned(mode, "20260101000000")
            self.assertEqual(r.returncode, 1, mode)
            self.assertIn("DB_APPLY_REFUSED", r.stderr)
        self.assertEqual(sql(TEST_URL, "select count(*) from mail.messages"), "2")
        self.assertEqual(sql(TEST_URL, "select to_regclass('public.horses') is not null"), "t")

    def test_sixth_inspector_attacks_are_refused(self) -> None:
        sql(TEST_URL, SIXTH_SETUP)
        attacks = SIXTH_ATTACKS
        for i, (label, body) in enumerate(attacks.items()):
            v = f"2026010100000{i}"
            self.add(v, label, body)
            r = self.run_mode("apply", v)
            self.assertEqual(r.returncode, 1, label)
            Path(self.mig, f"{v}_{label}.sql").unlink()
        self.assertEqual(self.listed(), [])
        self.assertEqual(sql(TEST_URL, SIXTH_PROOF), "t")

    def test_round16_catalog_catches_role_grants_column_grants_defaults_and_untracked_kinds(self) -> None:
        sql(TEST_URL, ROUND16_SETUP)
        attacks = ROUND16_ATTACKS
        for i, (label, body) in enumerate(attacks.items()):
            v = f"2026010100000{i}"
            self.add(v, label, body)
            r = self.run_unscanned("dry-run", v)
            self.assertEqual(r.returncode, 1, label)
            self.assertIn("DB_APPLY_REFUSED", r.stderr, label)
            Path(self.mig, f"{v}_{label}.sql").unlink()
        self.assertEqual(sql(TEST_URL, ROUND16_PROOF), "t")

    def test_round17_catalog_catches_changes_to_existing_things(self) -> None:
        sql(TEST_URL, ROUND17_SETUP)
        attacks = ROUND17_ATTACKS
        for i, (label, body) in enumerate(attacks.items()):
            v = f"202601010000{i:02d}"
            self.add(v, label, body)
            r = self.run_unscanned("dry-run", v)
            self.assertEqual(r.returncode, 1, label)
            self.assertIn("DB_APPLY_REFUSED", r.stderr, label)
            Path(self.mig, f"{v}_{label}.sql").unlink()

    def test_additive_changes_to_existing_tables_pass(self) -> None:
        sql(TEST_URL, "create schema app; create table app.horses (id int primary key, name text);")
        self.add("20260101000000", "add", ADDITIVE_BODY)
        self.assertEqual(self.run_mode("apply", "20260101000000").returncode, 0)

    def test_two_files_with_one_version_and_a_renamed_file_are_refused(self) -> None:
        self.add("20260101000000", "reviewed", "create table public.t1 (id int);\n")
        self.assertEqual(self.run_mode("plan", "20260101000000_other.sql").returncode, 1)
        self.add("20260101000000", "twin", "create table public.t2 (id int);\n")
        r = self.run_mode("plan", "20260101000000_reviewed.sql")
        self.assertEqual(r.returncode, 1)
        self.assertIn("same version", r.stderr)

    def test_a_destructive_file_is_refused_in_every_mode_before_any_change(self) -> None:
        self.two_files()
        self.add("20260101000002", "bad", "drop table public.t1;\n")
        for mode in ("plan", "dry-run", "apply"):
            r = self.run_mode(mode, "20260101000000,20260101000001,20260101000002")
            self.assertEqual(r.returncode, 1, mode)
            self.assertIn("20260101000002_bad.sql line 1", r.stderr)
        self.assertEqual(self.listed(), [])
        self.assertEqual(sql(TEST_URL, "select to_regclass('public.t1') is null"), "t")


if __name__ == "__main__":
    unittest.main(verbosity=2)
