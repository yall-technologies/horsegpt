"""Tests for baseline_dump_check.py. Run: python3 -m unittest scripts/test_baseline_dump_check.py"""
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(__file__))
import baseline_dump_check as chk  # noqa: E402


def dump(tables: int, funcs: int, lock_tables: int = 39, lock_funcs: int = 6, extra: str = "") -> str:
    parts = [f'CREATE TABLE "horsegpt"."t{i}" (id int);' for i in range(tables)]
    parts += [f'CREATE OR REPLACE FUNCTION "horsegpt"."f{i}"() RETURNS int AS $$ select 1 $$ LANGUAGE sql;' for i in range(funcs)]
    parts += [f'CREATE TABLE "horsegpt_lockbox"."t{i}" (id int);' for i in range(lock_tables)]
    parts += [f'CREATE OR REPLACE FUNCTION "horsegpt_lockbox"."f{i}"() RETURNS int AS $$ select 1 $$ LANGUAGE sql;' for i in range(lock_funcs)]
    return "\n".join(parts) + "\n" + extra


def run(sql: str) -> int:
    with tempfile.NamedTemporaryFile("w", suffix=".sql", delete=False) as f:
        f.write(sql)
    try:
        return chk.main(f.name)
    finally:
        os.unlink(f.name)


class BaselineDumpCheck(unittest.TestCase):
    def test_full_dump_passes(self):
        self.assertEqual(run(dump(297, 898)), 0)

    def test_short_dump_fails(self):
        self.assertEqual(run(dump(10, 10)), 1)

    def test_row_data_fails(self):
        self.assertEqual(run(dump(297, 898, extra='INSERT INTO "horsegpt"."t1" VALUES (1);\n')), 1)

    def test_other_systems_fail(self):
        self.assertEqual(run(dump(297, 898, extra='CREATE TABLE "mail"."queue" (id int);\n')), 1)


if __name__ == "__main__":
    unittest.main()
