"""Usage: python3 scripts/backend_backup_test.py (the pretend cloud of cloud_store_test.py)"""

from __future__ import annotations

import unittest
from unittest import mock

import backend_backup
from cloud_store import CloudError
from cloud_store_test import CloudCase, Pretend

OLD, NEW = "20261224T110000Z", "20261225T110000Z"


class CopyTest(CloudCase):
    def saved(self, stamp: str, body: str) -> None:
        dump = self.folder / f"yalls_backend_{stamp}.dump"
        dump.write_text(body)
        with mock.patch.object(self.store, "trim", return_value=[]) as trim:
            backend_backup.save(self.store, dump, 3)
        trim.assert_called_once_with(3)

    def test_the_newest_copy_comes_back_whole(self) -> None:
        self.saved(OLD, "old " * 20)
        self.saved(NEW, "new " * 20)
        self.assertEqual(backend_backup.fetch(self.store, self.folder / "b").read_text(), "new " * 20)
        self.assertEqual(backend_backup.fetch(self.store, self.folder / "b", OLD).read_text(), "old " * 20)
        del Pretend.files[f"nightly/yalls_backend_{NEW}.dump.sha256.part000"]  # cut off before its last file
        self.assertRaises(CloudError, backend_backup.fetch, self.store, self.folder / "b", NEW)

    def test_a_changed_copy_is_refused(self) -> None:
        self.saved(NEW, "new " * 20)
        Pretend.files[f"nightly/yalls_backend_{NEW}.dump.part001"] = b"xxxxxxxxxx"
        with self.assertRaisesRegex(CloudError, "not the file"):
            backend_backup.fetch(self.store, self.folder / "b")


if __name__ == "__main__":
    unittest.main()
