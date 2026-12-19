#!/usr/bin/env python3
"""Proves pipeline/sqllit.py writes safe literals, and with psql on PATH and SQLLIT_TEST_DB set, that a NUL plus
a backslash-command payload loads as plain text and runs nothing.
Usage: python3 scripts/loaders/pipeline/sqllit_test.py"""
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import sqllit

HEAD = "create temp table t (n int, v text); insert into t values"
TAIL = "select string_agg(encode(convert_to(v, 'UTF8'), 'hex'), ',' order by n) from t;"
PAYLOADS = ["a\x00", "x' \\! touch {mark} #", "line1\nline2\r\n", "tab\there", "o'brien \\ back", "é ünï 🐎"]


class LitTest(unittest.TestCase):
    def test_plain_values(self):
        self.assertEqual(sqllit.lit(None), "null")
        self.assertEqual(sqllit.lit(""), "null")
        self.assertEqual(sqllit.lit("", keep_empty=True), "E''")
        self.assertEqual(sqllit.lit(True), "true")
        self.assertEqual(sqllit.lit(7), "7")
        self.assertEqual(sqllit.lit(1.5), "1.5")
        self.assertEqual(sqllit.lit({"a": 1}, jsonb=True), "E'{\"a\": 1}'::jsonb")
        self.assertEqual(sqllit.lit("  x ", strip=True), "E'x'")

    def test_no_control_characters_reach_psql(self):
        for text in PAYLOADS:
            out = sqllit.lit(text)
            self.assertFalse(any(ord(c) < 0x20 or ord(c) == 0x7F for c in out), out)

    def test_json_nul_and_surrogates(self):
        out = sqllit.lit({"a": "x\x00\x00y", "b": "\\u0000", "c": "\ud800"}, jsonb=True)
        self.assertNotIn("\\\\u0000\"", out.replace("\\\\\\\\u0000", ""))
        self.assertIn("xy", out)
        self.assertEqual(sqllit.lit("a\ud800b"), "E'a?b'")

    def test_non_finite_refused(self):
        for bad in (float("nan"), float("inf")):
            with self.assertRaises(ValueError):
                sqllit.lit(bad)

    @unittest.skipUnless(os.environ.get("SQLLIT_TEST_DB"), "set SQLLIT_TEST_DB to run against Postgres")
    def test_round_trip_in_psql(self):
        with tempfile.TemporaryDirectory() as tmp:
            mark = os.path.join(tmp, "SHELL_RAN")
            texts = [p.format(mark=mark) for p in PAYLOADS]
            values = ",\n".join(f"({i}, {sqllit.lit(v)})" for i, v in enumerate(texts))
            sql = "\n".join([HEAD, values + ";", TAIL])
            args = ["psql", os.environ["SQLLIT_TEST_DB"], "-X", "-A", "-t", "-q", "-v", "ON_ERROR_STOP=1", "-1"]
            done = subprocess.run([*args, "-f", "-"], input=sql, text=True, capture_output=True, check=True)
            got = [bytes.fromhex(h).decode() for h in done.stdout.strip().split(",")]
            self.assertEqual(got, [t.replace("\x00", "") for t in texts])
            self.assertFalse(os.path.exists(mark))


if __name__ == "__main__":
    unittest.main()
