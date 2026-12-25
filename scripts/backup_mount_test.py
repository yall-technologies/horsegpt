"""Usage: python3 scripts/backup_mount_test.py (no Google Drive needed)"""

from __future__ import annotations

import tempfile
import unittest
from pathlib import Path
from unittest import mock

import backup_mount

STAMP = "20261225T060000Z"


def fill(folder: Path, stamp: str) -> None:
    for path in backup_mount.files_of(folder, stamp):
        path.write_text("x")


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
        fill(self.folder, STAMP)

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
        with self.assertRaisesRegex(backup_mount.MountError, "not in "):
            self.wait([b"1AbC"])


class SaveAndTrimTest(unittest.TestCase):
    def setUp(self) -> None:
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)

    def stamps(self) -> list[str]:
        return sorted({p.name[len("horsegpt_app_"):][:4] for p in self.folder.iterdir()})

    def trim(self, keep: int, unsent: set[str]) -> list[str]:
        with mock.patch.object(backup_mount, "is_sent", lambda p: p.is_file() and not any(u in p.name for u in unsent)):
            backup_mount.trim(self.folder, keep)
        return self.stamps()

    def save(self) -> str:
        with tempfile.TemporaryDirectory() as tmp:
            for path in backup_mount.files_of(Path(tmp), STAMP):
                path.write_text("new")
            return backup_mount.save(Path(tmp), self.folder, STAMP)

    def test_a_backup_that_is_there_is_not_written_over(self) -> None:
        fill(self.folder, STAMP)
        self.assertEqual(self.save(), "was there already")
        self.assertEqual({p.read_text() for p in self.folder.iterdir()}, {"x"})

    def test_a_half_saved_one_is_taken_out_first_and_no_other(self) -> None:
        fill(self.folder, STAMP)
        fill(self.folder, "2025")
        *half, last = backup_mount.files_of(self.folder, STAMP)
        last.unlink()
        gone = []
        with mock.patch.object(Path, "unlink", autospec=True, side_effect=lambda p: gone.append(p)):
            self.save()
        self.assertEqual(gone, half)
        self.assertEqual({p.read_text() for p in backup_mount.files_of(self.folder, STAMP)}, {"new"})
        self.assertEqual({p.read_text() for p in backup_mount.files_of(self.folder, "2025")}, {"x"})

    def test_nothing_is_saved_when_the_mac_has_only_half(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            self.assertRaises(backup_mount.MountError, backup_mount.save, Path(tmp), self.folder, STAMP)

    def test_nights_that_drive_did_not_send_never_push_out_a_good_copy(self) -> None:
        nights = ["0001", "0002", "0003", "0004", "0005", "0006"]
        for stamp in nights:
            fill(self.folder, stamp)
        self.assertEqual(self.trim(3, unsent={"0004", "0005", "0006"}), nights)
        self.assertEqual(self.trim(3, unsent={"0004", "0005"}), ["0002", "0003", "0004", "0005", "0006"])
        self.assertEqual(self.trim(3, unsent=set()), ["0004", "0005", "0006"])
        self.assertRaises(backup_mount.MountError, backup_mount.trim, self.folder, 0)


if __name__ == "__main__":
    unittest.main()
