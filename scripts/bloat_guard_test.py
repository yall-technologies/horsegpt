#!/usr/bin/env python3
"""Unit tests for scripts/bloat_guard.py."""

from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

import bloat_guard


class BloatGuardTests(unittest.TestCase):
    def test_allows_small_text_and_formatted_json(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "small.ts"
            p.write_text("export const ok = true;\n", encoding="utf-8")
            self.assertEqual(bloat_guard.check_file(p, "web/src/small.ts"), [])

            j = Path(tmp) / "formatted.json"
            j.write_text("{\n  \"a\": 1,\n  \"b\": 2\n}\n", encoding="utf-8")
            self.assertEqual(bloat_guard.check_file(j, "web/src/formatted.json"), [])

    def test_blocks_text_file_over_100kb(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "huge.ts"
            p.write_text("x" * (bloat_guard.TEXT_LIMIT_BYTES + 1), encoding="utf-8")
            errs = bloat_guard.check_file(p, "web/src/huge.ts")
            self.assertEqual(len(errs), 1)
            self.assertIn("text file", errs[0])

    def test_blocks_binary_file_over_500kb(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "huge.png"
            p.write_bytes(b"\x89PNG\x00" + b"\x01" * bloat_guard.BINARY_LIMIT_BYTES)
            errs = bloat_guard.check_file(p, "web/public/huge.png")
            self.assertEqual(len(errs), 1)
            self.assertIn("binary file", errs[0])

    def test_blocks_single_line_mega_json_over_2000_chars(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "mega.json"
            p.write_text('{"k":"' + ("a" * (bloat_guard.JSON_SINGLE_LINE_LIMIT + 50)) + '"}', encoding="utf-8")
            errs = bloat_guard.check_file(p, "web/src/mega.json")
            self.assertEqual(len(errs), 1)
            self.assertIn("single-line JSON", errs[0])

    def test_allowlists_sql_migrations(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "20261220073000_horsegpt_roadmap_items.sql"
            p.write_text("-- seed\n" + ("x" * (bloat_guard.TEXT_LIMIT_BYTES + 5000)), encoding="utf-8")
            errs = bloat_guard.check_file(p, "web/supabase/migrations/20261220073000_horsegpt_roadmap_items.sql")
            self.assertEqual(errs, [])


if __name__ == "__main__":
    unittest.main()
