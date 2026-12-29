"""The local check's throwaway database starts on a Mac, on Linux and as root.
Usage: python3 scripts/local_check_test.py"""

import os
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import local_check as lc


class LocalCheck(unittest.TestCase):
    def setUp(self) -> None:
        held = tempfile.TemporaryDirectory(prefix="hg-", dir="/tmp")
        self.addCleanup(held.cleanup)
        self.folder = Path(held.name).resolve()

    def patch(self, target: object, name: str, value: object) -> None:
        patch = mock.patch.object(target, name, value)
        patch.start()
        self.addCleanup(patch.stop)

    def installed(self, *versions: str) -> None:
        for v in versions:
            (self.folder / v / "bin").mkdir(parents=True)
            (self.folder / v / "bin" / "initdb").touch()
        self.patch(lc, "PG_HOMES", ())
        self.patch(lc, "LINUX_PG", self.folder)
        self.patch(lc.shutil, "which", lambda name: None)

    def test_postgres_is_found_where_linux_keeps_it(self) -> None:
        self.installed("9", "16", "18", "common")
        self.assertEqual(lc.pg_home(), self.folder / "18" / "bin")

    def test_a_missing_or_too_old_postgres_is_said_in_plain_words(self) -> None:
        self.installed("9", "15")
        with self.assertRaisesRegex(SystemExit, "not installed"):
            lc.pg_home()

    def test_root_hands_the_server_to_another_user(self) -> None:
        self.patch(lc.os, "geteuid", lambda: 0)
        self.patch(lc.shutil, "which", lambda name: f"/usr/sbin/{name}")
        given = mock.Mock()
        self.patch(lc.shutil, "chown", given)
        self.assertEqual(lc.server_user(self.folder), ["runuser", "-u", "postgres", "--"])
        given.assert_called_once_with(self.folder, "postgres")
        given.side_effect = LookupError
        with self.assertRaisesRegex(SystemExit, "ordinary user"):
            lc.server_user(self.folder)
        self.patch(lc.os, "geteuid", lambda: 501)
        self.assertEqual(lc.server_user(self.folder), [])

    def test_the_whole_command_starts_here(self) -> None:
        """The real thing on this machine, with one small database file and one small check."""
        (self.folder / "test").mkdir()
        (self.folder / "migrations").mkdir()
        (self.folder / "test" / "auth_stub.sql").write_text("create table started (a int);")
        self.patch(lc, "SUPABASE", self.folder)
        asks = 'echo "$DATABASE_URL" > url && psql "$DATABASE_URL" -c "select a from started"'
        self.patch(lc, "checks", lambda: [("asks the database", ["sh", "-c", asks], self.folder)])
        with mock.patch.dict(os.environ, {"LC_ALL": "nowhere"}), mock.patch("builtins.print") as said:
            self.assertEqual(lc.main(), 0, said.call_args_list)
        ran_in = (self.folder / "url").read_text().strip().partition("host=")[2]
        left = subprocess.run(["pgrep", "-f", f"{ran_in}/data"], capture_output=True, text=True)
        self.assertEqual(left.stdout, "", "the database is stopped again")


if __name__ == "__main__":
    unittest.main()
