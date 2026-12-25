"""Usage: python3 scripts/backup_mount_test.py (no Google Drive needed)"""

from __future__ import annotations

import tempfile
import unittest
from pathlib import Path
from unittest import mock

import backup_mount

STAMP = "20261225T060000Z"


class FindTest(unittest.TestCase):
    def test_only_a_folder_that_is_there_counts_and_none_is_made(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            for account in ("GoogleDrive-a", "GoogleDrive-b"):
                (Path(tmp) / account).mkdir()
            mounts = f"{tmp}/GoogleDrive-*"
            self.assertRaises(backup_mount.MountError, backup_mount.find, "Shared drives/Backups", mounts)
            self.assertFalse((Path(tmp) / "GoogleDrive-a/Shared drives").exists())
            folder = Path(tmp) / "GoogleDrive-b/Shared drives/Backups"
            folder.mkdir(parents=True)
            self.assertEqual(backup_mount.find("Shared drives/Backups", mounts), folder)
            (Path(tmp) / "GoogleDrive-a/Shared drives/Backups").mkdir(parents=True)
            self.assertRaises(backup_mount.MountError, backup_mount.find, "Shared drives/Backups", mounts)


class WaitTest(unittest.TestCase):
    def setUp(self) -> None:
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)
        for suffix in backup_mount.SUFFIXES:
            (self.folder / f"horsegpt_app_{STAMP}{suffix}").write_text("x")

    def wait(self, numbers: list, limit: float = 60) -> tuple[list[str], int]:
        """Waits while Drive's number of every file goes through `numbers`, one step at each pause."""
        step = iter(numbers)
        now = [next(step)]

        def number(_path: Path, _name: str) -> bytes:
            if now[0] is None:
                raise OSError("no such attribute")
            return now[0]

        def pause(_seconds: float) -> None:
            now[0] = next(step)

        with mock.patch.object(backup_mount.os, "getxattr", number, create=True), \
                mock.patch.object(backup_mount.time, "sleep", side_effect=pause) as naps:
            return backup_mount.wait(self.folder, STAMP, limit), naps.call_count

    def test_it_waits_until_drive_has_sent_every_file(self) -> None:
        names, naps = self.wait([None, b"local-12", b"1AbC"])
        self.assertEqual((len(names), naps), (4, 2))

    def test_a_file_that_is_never_sent_fails(self) -> None:
        with self.assertRaisesRegex(backup_mount.MountError, "has not sent"):
            self.wait([b"local-12"], limit=0)

    def test_a_file_that_is_missing_fails_at_once(self) -> None:
        (self.folder / f"horsegpt_app_{STAMP}.manifest.json").unlink()
        with self.assertRaisesRegex(backup_mount.MountError, "not in the Drive folder"):
            self.wait([b"1AbC"])


if __name__ == "__main__":
    unittest.main()
