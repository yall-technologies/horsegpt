#!/usr/bin/env python3
"""A database change stays the file that was run (db_guard_seal.py). Usage: python3 scripts/db_guard_seal_test.py"""
import os
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import db_apply
import three_way_match as match
from db_guard_seal import SEALED_AFTER, frozen, seal, unsealed

NEW, OLD = "20270101000000", "20260101000000"
GIT = ["git", "-c", "user.name=t", "-c", "user.email=t@example.test", "-c", "commit.gpgsign=false"]


class ChangeSeal(unittest.TestCase):
    def setUp(self) -> None:
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.addCleanup(os.chdir, os.getcwd())
        os.chdir(tmp.name)
        self.git("init", "-q", "-b", "main")
        self.old, self.new = self.add(OLD), None
        self.git("add", "-A")
        self.git("commit", "-qm", "main")
        self.git("checkout", "-qb", "work")
        self.new = self.add(NEW)
        self.files = {OLD: self.old, NEW: self.new}
        self.live = {OLD: "", NEW: ",".join(seal(self.new, Path(match.UNDO_DIR)))}

    def git(self, *args: str) -> None:
        subprocess.run([*GIT, *args], check=True, capture_output=True)

    def add(self, version: str) -> Path:
        change, undo = (Path(d, f"{p}{version}_x.sql") for d, p in ((match.MIG_DIR, ""), (match.UNDO_DIR, "UNDO_")))
        for path in (change, undo):
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(f"-- {path.name}\n")
        return change

    def undo(self, change: Path) -> Path:
        return Path(match.UNDO_DIR, f"UNDO_{change.name}")

    def misses(self) -> list[str]:
        return unsealed(self.files, self.live, Path(match.UNDO_DIR)) + frozen("main", match.MIG_DIR, match.UNDO_DIR)

    def test_the_files_that_ran_pass(self) -> None:
        self.assertGreater(NEW, SEALED_AFTER)
        self.assertEqual(self.misses(), [])

    def test_a_new_change_must_stay_as_it_ran(self) -> None:
        for path in (self.new, self.undo(self.new)):
            kept = path.read_text()
            path.write_text(kept + "\n")
            self.assertIn("is not the file that was run", self.misses()[0])
            path.write_text(kept)
        self.undo(self.new).unlink()
        self.assertEqual(len(self.misses()), 1)

    def test_a_new_change_needs_the_pipelines_record(self) -> None:
        self.live[NEW] = ""
        self.assertIn("without a seal", self.misses()[0])

    def test_a_change_on_main_stays_as_it_is(self) -> None:
        for path in (self.old, self.undo(self.old)):
            kept = path.read_text()
            path.write_text("other\n")
            self.assertIn("already ran and can't change", self.misses()[0])
            self.git("commit", "-qam", "edited")
            self.assertEqual(len(self.misses()), 1)
            path.rename(path.with_name("moved.sql"))
            self.assertEqual(len(self.misses()), 1)
            path.with_name("moved.sql").rename(path)
            path.unlink()
            self.assertEqual(len(self.misses()), 1)
            path.write_text(kept)
            self.git("commit", "-qam", "back")
            self.assertEqual(self.misses(), [])

    def test_the_pipeline_records_the_seal(self) -> None:
        with mock.patch.object(db_apply, "UNDO_DIR", Path(match.UNDO_DIR)):
            line = db_apply.body(self.new).splitlines()[-1]
        self.assertTrue(line.startswith("insert into supabase_migrations.schema_migrations"))
        self.assertIn("array['" + "', '".join(seal(self.new, Path(match.UNDO_DIR))) + "']", line)

    def test_a_change_file_cannot_write_the_list_itself(self) -> None:
        with self.assertRaisesRegex(db_apply.Refused, "own check or list"):
            db_apply.refuse_destructive("x.sql", "insert into supabase_migrations.schema_migrations values ('2');")

    def test_a_base_that_cannot_be_read_is_a_miss(self) -> None:
        self.assertIn("can't compare", frozen("nowhere", match.MIG_DIR)[0])

    def test_the_match_turns_red(self) -> None:
        def run() -> int:
            match.misses.clear()
            with mock.patch.multiple(match, main_sha=lambda: "a" * 40, live_sha=lambda _: "a" * 40,
                                     live_entries=lambda: self.live, frozen=lambda _, *f: frozen("main", *f)):
                return match.main()
        self.new.write_text("-- ran\n")
        future = f"change file {NEW} is dated in the future"
        self.assertEqual((run(), len(match.misses), future in match.misses), (1, 2, True))
        self.live[NEW] = ",".join(seal(self.new, Path(match.UNDO_DIR)))
        self.assertEqual((run(), match.misses), (1, [future]))
        self.old.write_text("-- edited\n")
        run()
        self.assertEqual(len(match.misses), 2)


if __name__ == "__main__":
    unittest.main()
