"""Usage: python3 scripts/cloud_store_test.py (a small server stands in for GitHub, the function and the storage)"""

from __future__ import annotations

import contextlib
import io
import json
import os
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest import mock

import backup_cloud
import backup_restore
import cloud_store
import pull_state
from backup_crypto import CryptoError, decrypt_file, key_from_env
from backup_drive import sync_backup
from backup_mount import MountError, files_of

LAST = ".manifest.json.sha256"
OLD, NEW = "20261224T060000Z", "20261225T060000Z"


class Pretend(BaseHTTPRequestHandler):
    files: dict[str, bytes] = {}
    fail_next: list[int] = []
    lose_next: list[bytes | None] = []  # the file gets in, its answer is lost; bytes: something else got in

    def log_message(self, *_: object) -> None:
        """Quiet."""

    def close_connection_now(self) -> None:
        self.close_connection = True
        self.connection.close()

    def reply(self, status: int, body: bytes) -> None:
        self.send_response(status)
        if status == 429:
            self.send_header("Retry-After", "7")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:
        if self.path.startswith("/pass"):
            return self.reply(200, b'{"value": "signed"}')
        return self.reply(200, self.files[self.path.removeprefix("/storage/v1/")])

    def do_PUT(self) -> None:
        body = self.rfile.read(int(self.headers["Content-Length"]))
        if self.fail_next:
            return self.reply(self.fail_next.pop(), b"busy")
        name = self.path.removeprefix("/storage/v1/")
        if name in self.files:
            return self.reply(400, b'{"statusCode": "409", "error": "Duplicate"}')
        self.files[name] = body
        if self.lose_next:
            self.files[name] = self.lose_next.pop() or body
            return self.close_connection_now()
        return self.reply(200, b"{}")

    def do_POST(self) -> None:
        ask = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        where = ask["folder"] + "/"
        if self.headers["Authorization"] != "Bearer signed":
            return self.reply(403, b"no")
        if ask["op"] == "list":
            files = [{"name": n.removeprefix(where)} for n in self.files if n.startswith(where)]
            return self.reply(200, json.dumps({"files": files}).encode())
        if ask["op"] == "remove":
            for name in ask["names"]:
                del self.files[where + name]
            return self.reply(200, b'{"removed": []}')
        if ask["op"] == "put" and any(where + n in self.files for n in ask["names"]):
            return self.reply(409, b'{"error": "storage POST: 400 Duplicate"}')
        return self.reply(200, json.dumps({"links": {n: f"/{where}{n}" for n in ask["names"]}}).encode())


class CloudCase(unittest.TestCase):
    def setUp(self) -> None:
        server = ThreadingHTTPServer(("127.0.0.1", 0), Pretend)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)
        at = f"http://127.0.0.1:{server.server_port}"
        for patch in (
            mock.patch.object(Pretend, "files", {}), mock.patch.object(Pretend, "fail_next", []),
            mock.patch.object(Pretend, "lose_next", []),
            mock.patch.object(cloud_store, "PART_BYTES", 10), mock.patch.object(cloud_store, "PAUSE_SEC", 0),
            mock.patch.dict(os.environ, {"ACTIONS_ID_TOKEN_REQUEST_URL": f"{at}/pass?v=1",
                                         "ACTIONS_ID_TOKEN_REQUEST_TOKEN": "t"}),
        ):
            patch.start()
            self.addCleanup(patch.stop)
        self.store = cloud_store.CloudStore("nightly", f"{at}/functions/v1/cloud-store")

    def fill(self, stamp: str, text: str = "x") -> None:
        for path in files_of(self.folder, stamp):
            path.write_text(text)


class StoreTest(CloudCase):
    def test_a_big_file_goes_in_parts_and_comes_back_whole(self) -> None:
        path = self.folder / "horsegpt_app_x.dump.enc"
        for size in (0, 9, 10, 11, 20, 1001):
            path.write_bytes(bytes(i % 251 for i in range(size)))
            self.store.put(path)
            parts = self.store.parts()[path.name]
            self.assertEqual(len(parts), max(1, -(-size // 10)))
            back = self.store.get(path.name, self.folder / "..")
            self.assertEqual(back.read_bytes(), path.read_bytes())
            back.unlink()
            self.store.remove(path.name)
            self.assertEqual(Pretend.files, {})

    def test_it_tries_again_when_the_other_side_is_busy_and_stops_at_a_no(self) -> None:
        path = self.folder / "a"
        path.write_bytes(b"12345")
        Pretend.fail_next[:] = [503, 502]
        self.store.put(path)
        self.assertEqual(Pretend.files["nightly/a"], b"12345")
        with self.assertRaisesRegex(cloud_store.CloudError, "409"):
            self.store.put(path)
        Pretend.files.clear()
        Pretend.fail_next[:] = [500] * 9
        with self.assertRaisesRegex(cloud_store.CloudError, "500 after"):
            self.store.put(path)

    def test_too_many_requests_is_waited_out(self) -> None:
        path = self.folder / "a"
        path.write_bytes(b"12345")
        Pretend.fail_next[:] = [429, 429]
        with mock.patch.object(cloud_store.time, "sleep") as slept:
            self.store.put(path)
        self.assertEqual([c.args[0] for c in slept.call_args_list], [7, 7])  # as long as it asked for
        self.assertEqual(Pretend.files["nightly/a"], b"12345")

    def test_a_copy_that_was_changed_on_the_way_is_not_called_saved(self) -> None:
        self.fill(NEW, "whole and long enough for parts")
        real = self.store.put

        def changed(path: Path) -> None:
            real(path)
            Pretend.files[next(iter(Pretend.files))] = b"0123456789"

        with mock.patch.object(self.store, "put", changed):
            with self.assertRaisesRegex(cloud_store.CloudError, "not the file"):
                backup_cloud.save(self.store, self.folder, NEW)
        self.assertFalse([n for n in Pretend.files if n.endswith(LAST)])  # so it never counts as whole

    def test_a_lost_answer_does_not_fail_a_file_that_got_in(self) -> None:
        path = self.folder / "a"
        path.write_bytes(b"0123456789abcde")
        Pretend.lose_next[:] = [None, None]
        self.store.put(path)
        self.assertEqual(self.store.get("a", self.folder / "..").read_bytes(), path.read_bytes())
        (self.folder / ".." / "a").unlink()
        path.rename(self.folder / "b")
        Pretend.lose_next[:] = [b"somebody else's"]
        with self.assertRaises(cloud_store.AlreadyThere):
            self.store.put(self.folder / "b")

    def test_no_pass_no_address_and_a_missing_file_are_said_plainly(self) -> None:
        with self.assertRaisesRegex(cloud_store.CloudError, "not in the cloud"):
            self.store.get("b", self.folder)
        with mock.patch.dict(os.environ, clear=True):
            self.assertRaisesRegex(cloud_store.CloudError, "id-token", self.store.parts)
            self.assertRaisesRegex(cloud_store.CloudError, "not set", cloud_store.CloudStore, "nightly")
        with self.assertRaisesRegex(cloud_store.CloudError, "https"):
            cloud_store._send("http://example.test/")


class BackupTest(CloudCase):
    def test_the_newest_whole_backup_comes_back(self) -> None:
        self.fill(OLD)
        self.fill(NEW)
        backup_cloud.save(self.store, self.folder, OLD)
        for path in files_of(self.folder, NEW)[:-1]:  # cut off before its last file
            self.store.put(path)
        self.assertEqual(backup_cloud.fetch(self.store, self.folder / "back"), OLD)
        self.store.put(files_of(self.folder, NEW)[-1])
        self.assertEqual(backup_cloud.fetch(self.store, self.folder / "back"), NEW)
        self.assertEqual(backup_cloud.fetch(self.store, self.folder / "back", OLD), OLD)

    def test_a_half_backup_is_not_saved_and_an_empty_folder_fails(self) -> None:
        self.fill(NEW)
        files_of(self.folder, NEW)[1].unlink()
        self.assertRaises(MountError, backup_cloud.save, self.store, self.folder, NEW)
        self.assertEqual(Pretend.files, {})
        self.assertRaises(cloud_store.CloudError, backup_cloud.fetch, self.store, self.folder)

    def test_notes_go_up_locked_and_empty_ones_are_left_out(self) -> None:
        (self.folder / f"horsegpt_app_{NEW}.errors.txt").write_text("a member's row")
        (self.folder / f"horsegpt_app_{NEW}.count_diff.txt").write_text("")
        with mock.patch.dict(os.environ, {"BACKUP_ENCRYPTION_KEY": "", "CLOUD_STORE_URL": self.store.url}):
            self.assertRaises(CryptoError, backup_cloud.notes, self.store, self.folder, NEW)
            self.assertEqual(backup_cloud.main(["notes", "nightly", str(self.folder), NEW]), 1)
        self.assertEqual(Pretend.files, {})
        with mock.patch.dict(os.environ, {"BACKUP_ENCRYPTION_KEY": "made up for this test"}):
            self.assertEqual(backup_cloud.notes(self.store, self.folder, NEW), 1)
            self.assertEqual(backup_cloud.notes(self.store, self.folder, OLD), 0)
            name = f"horsegpt_app_{NEW}.errors.txt.enc"
            self.assertNotIn(b"member", b"".join(Pretend.files.values()))
            back = self.folder / "back"
            back.mkdir()
            opened = decrypt_file(self.store.get(name, back), back / "opened", key_from_env())
        self.assertEqual(opened.read_text(), "a member's row")
        self.assertEqual(set(self.store.parts()), {name})

    def test_a_locked_backup_opens_after_the_trip(self) -> None:
        dump = self.folder / f"horsegpt_app_{NEW}.dump"
        env = {"BACKUP_ENCRYPTION_KEY": "made up for this test",
               "HORSEGPT_BACKUP_DRIVE_LOCAL_DIR": str(self.folder / "locked")}
        dump.write_bytes(os.urandom(999))
        sync_backup(dump, env)
        backup_cloud.save(self.store, self.folder / "locked", NEW)
        self.assertNotIn(dump.read_bytes()[:10], b"".join(Pretend.files.values()))
        backup_cloud.fetch(self.store, self.folder / "back")
        opened = decrypt_file(self.folder / "back" / f"{dump.name}.enc", self.folder / "opened", key_from_env(env))
        self.assertEqual(opened.read_bytes(), dump.read_bytes())
        said = io.StringIO()
        wrong = {**env, "BACKUP_ENCRYPTION_KEY": "another", "BACKUP_STAMP": NEW,
                 "BACKUP_WORK_DIR": str(self.folder / "w"),
                 "RESTORE_DATABASE_URL": "postgresql://postgres@127.0.0.1:1/horsegpt_restore_copy"}
        with mock.patch.dict(os.environ, wrong), contextlib.redirect_stdout(said):
            self.assertEqual(backup_restore.main(), 1)  # one plain line, no page of errors
        self.assertRegex(said.getvalue(), r"^separate-copy restore failed: could not decrypt [^\n]+\n$")


class PullStateTest(CloudCase):
    def test_part_done_pulls_go_on_and_finished_ones_are_cleared(self) -> None:
        here, next_run = self.folder / "here", self.folder / "next"
        here.mkdir()
        self.assertEqual(pull_state.take(self.store, next_run), 0)
        (here / "wpra.pull").write_bytes(os.urandom(500))
        (here / "wpra.pull.since").write_text("2026-12-26")
        self.assertEqual(pull_state.keep(self.store, here), 2)
        self.assertEqual(pull_state.take(self.store, next_run), 2)
        self.assertEqual((next_run / "wpra.pull").read_bytes(), (here / "wpra.pull").read_bytes())
        (here / "wpra.pull").unlink()
        pull_state.keep(self.store, here)  # smaller: no part of the first one is left
        self.assertEqual(pull_state.take(self.store, self.folder / "third"), 1)
        (here / "wpra.pull.since").unlink()
        self.assertEqual(pull_state.keep(self.store, here), 0)
        self.assertEqual(Pretend.files, {})


if __name__ == "__main__":
    unittest.main()
