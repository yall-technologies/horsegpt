#!/usr/bin/env python3
"""Unit and CLI tests for scripts/bloat_guard.py."""

from __future__ import annotations

import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import bloat_guard

GUARD = Path(__file__).resolve().parent / "bloat_guard.py"
REPO = Path(__file__).resolve().parent.parent
OLD_FEED = "".join(f"const old{n} = {n};\n" for n in range(20))
LIMITS = bloat_guard.StaleLimits(days=14, min_lines=8, share_percent=60)
NEWER_WORK = "".join(f"const newer{n} = {n};\n" for n in range(12))


def git(root: Path, *args: str) -> None:
    subprocess.run(["git", "-C", str(root), *args], check=True, capture_output=True, text=True)


def run_guard(root: Path) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, str(GUARD), "--root", str(root)],
        capture_output=True,
        text=True,
        check=False,
    )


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

    def test_allows_asset_and_lockfile_over_100kb(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            png = Path(tmp) / "logo.png"
            png.write_bytes(b"\x89PNG\x00" + b"\x01" * (bloat_guard.TEXT_LIMIT_BYTES + 50))
            self.assertEqual(bloat_guard.check_file(png, "web/public/logo.png"), [])

            lock = Path(tmp) / "package-lock.json"
            lock.write_text("{\n" + ("  \"k\": 1,\n" * 20000) + "  \"z\": 1\n}\n", encoding="utf-8")
            self.assertGreater(lock.stat().st_size, bloat_guard.TEXT_LIMIT_BYTES)
            self.assertEqual(bloat_guard.check_file(lock, "vendor/package-lock.json"), [])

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

    def test_blocks_tracked_refactor_map(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "refactor-map.yaml"
            p.write_text("generated: local\n", encoding="utf-8")
            errs = bloat_guard.check_file(p, ".blueprint/refactor-map.yaml")
            self.assertEqual(len(errs), 1)
            self.assertIn("refactor map is tracked", errs[0])

    def test_cli_passes_on_clean_repo(self) -> None:
        run = subprocess.run(
            [sys.executable, str(GUARD)],
            cwd=REPO,
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(run.returncode, 0, run.stdout + run.stderr)
        self.assertIn("BLOAT GUARD PASS", run.stdout)

    def test_cli_fails_on_simulated_tracked_file_over_100kb(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            git(root, "init")
            small = root / "ok.ts"
            small.write_text("export const ok = true;\n", encoding="utf-8")
            git(root, "add", "ok.ts")
            clean = run_guard(root)
            self.assertEqual(clean.returncode, 0, clean.stdout + clean.stderr)

            huge = root / "huge.ts"
            huge.write_text("x" * (bloat_guard.TEXT_LIMIT_BYTES + 1), encoding="utf-8")
            git(root, "add", "huge.ts")
            dirty = run_guard(root)
            self.assertNotEqual(dirty.returncode, 0, dirty.stdout + dirty.stderr)
            self.assertIn("huge.ts", dirty.stdout)
            self.assertIn(str(bloat_guard.TEXT_LIMIT_BYTES + 1), dirty.stdout)

    def stale_repo(self, root: Path) -> None:
        """main: an old feed.ts, then newer work added to it. HEAD is left on a fresh branch off main."""
        git(root, "init", "-b", "main")
        git(root, "config", "user.email", "test@example.com")
        git(root, "config", "user.name", "Test")
        self.commit(root, OLD_FEED, "old feed")
        self.commit(root, OLD_FEED + NEWER_WORK, "newer work")
        git(root, "checkout", "-b", "branch")

    def commit(self, root: Path, text: str, message: str) -> None:
        (root / "feed.ts").write_text(text, encoding="utf-8")
        git(root, "add", "feed.ts")
        git(root, "commit", "-m", message)

    def stale(self, root: Path) -> list[str]:
        return bloat_guard.check_stale(root, "main", LIMITS)

    def test_stale_blocks_pasting_back_an_old_copy(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.stale_repo(root)
            self.commit(root, OLD_FEED + "const mine = 1;\n", "my feature")
            errs = self.stale(root)
            self.assertEqual(len(errs), 1)
            self.assertIn("feed.ts: removes 12 of 12 lines", errs[0])
            with mock.patch.object(bloat_guard, "stale_limits", return_value=LIMITS):
                self.assertEqual(bloat_guard.main(["--root", tmp, "--stale-base", "main"]), 1)

    def test_stale_blocks_deleting_a_file_with_newer_work(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.stale_repo(root)
            git(root, "rm", "feed.ts")
            git(root, "commit", "-m", "tidy up")
            self.assertTrue(self.stale(root))

    def test_stale_needs_a_commit_id_and_a_real_reason(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.stale_repo(root)
            sha = bloat_guard.git_out(root, "rev-parse", "main").strip()
            self.commit(root, OLD_FEED, f"undo\n\nReplaces-Work: {sha[:10]} oops")
            self.assertEqual(len(self.stale(root)), 1)
            self.commit(root, OLD_FEED + "\n", f"why\n\nReplaces-Work: {sha[:10]} Kinnon asked for the simpler feed")
            self.assertEqual(self.stale(root), [])

    def test_stale_allows_adding_small_edits_and_moves(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.stale_repo(root)
            edited = NEWER_WORK.replace("newer0 ", "renamed0 ")
            self.commit(root, edited + OLD_FEED + "const mine = 1;\n", "move it, rename one, add one")
            self.assertEqual(self.stale(root), [])

    def test_stale_fails_when_the_base_is_unknown(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            self.stale_repo(Path(tmp))
            with mock.patch.object(bloat_guard, "stale_limits", return_value=LIMITS):
                self.assertEqual(bloat_guard.main(["--root", tmp, "--stale-base", "origin/nope"]), 1)

    def test_stale_fails_when_a_setting_is_missing(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            self.stale_repo(Path(tmp))
            missing = bloat_guard.PolicyError("setting stale_guard_days is missing")
            with mock.patch.object(bloat_guard, "stale_limits", side_effect=missing):
                self.assertEqual(bloat_guard.main(["--root", tmp, "--stale-base", "main"]), 1)

    def test_stale_obeys_the_settings(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.stale_repo(root)
            self.commit(root, OLD_FEED, "wipes 12 of 12 lines")
            self.assertEqual(len(bloat_guard.check_stale(root, "main", LIMITS)), 1)
            relaxed = bloat_guard.StaleLimits(days=14, min_lines=13, share_percent=60)
            self.assertEqual(bloat_guard.check_stale(root, "main", relaxed), [])


if __name__ == "__main__":
    unittest.main()
