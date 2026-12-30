"""After a playbook gets a new lock, its undo puts the old text back, and older proof records don't turn the copy job
red unless one was never saved or was changed. Run on a throwaway local database that has every change file applied.
Usage: DATABASE_URL=<a local database> python3 scripts/playbook/proof_sync_test.py"""

import contextlib
import copy
import io
import json
import os
import subprocess
import unittest
from urllib.parse import urlparse

import proof_sync
from lock_tool import UNDO, sync_files, sync_lines

URL = os.environ.get("DATABASE_URL", "")
FILES = sync_files()
BOOK = "mini-app"
STATE = """select jsonb_agg(jsonb_build_array(b.playbook_id, b.version, b.hash, b.body, b.approval_ref,
  (select jsonb_agg(to_jsonb(s) - 'id' order by s.position) from horsegpt.playbook_steps s
   where s.playbook_id = b.playbook_id)) order by b.playbook_id) from horsegpt.playbooks b"""


def sql(text: str) -> str:
    run = subprocess.run(["psql", "-At", "-v", "ON_ERROR_STOP=1", "-1", "-f", "-"], env=proof_sync.pg_env(URL),
                         input=text, capture_output=True, text=True)
    if run.returncode:
        raise AssertionError(run.stderr)
    return run.stdout.strip()


def record(ref: str, book_hash: str, **step: object) -> dict:
    steps = {"MA-1": {"status": "done", "evidence": [{"kind": "note", "ref": "a test"}]},
             "MA-2": {"status": "na", "why": "a test", **step}}
    return {"_file": ref, "playbook": BOOK, "playbook_hash": book_hash, "status": "open",
            "subject": {"kind": "pr", "ref": f"proof-sync-test-{ref}"}, "steps": steps}


def copy_job(*records: dict) -> tuple[int, str]:
    old, proof_sync.records = proof_sync.records, lambda: [copy.deepcopy(r) for r in records]
    os.environ["DB_URL"] = URL
    try:
        with contextlib.redirect_stdout(io.StringIO()) as said:
            return proof_sync.main(), said.getvalue()
    finally:
        proof_sync.records = old


@unittest.skipIf(len(FILES) < 2, "only one lock so far")
class AfterANewLock(unittest.TestCase):
    def setUp(self) -> None:
        self.assertIn(urlparse(URL).hostname, ("localhost", "127.0.0.1"), "a throwaway local database only")
        self.before, self.after = (sync_lines(f)[BOOK][0] for f in FILES[-2:])
        self.forward = FILES[-1].read_text()
        self.undo = (UNDO / f"UNDO_{FILES[-1].name}").read_text()
        sql(self.undo)
        self.addCleanup(sql, self.forward)

    def test_the_undo_puts_the_old_text_back_with_and_without_saved_proof(self) -> None:
        wanted = {pid: h for pid, (h, _) in sync_lines(FILES[-2]).items()}
        old = sql(STATE)
        self.assertEqual({b[0]: b[2] for b in json.loads(old)}, wanted)
        for with_proof in (False, True):
            with self.subTest(with_proof=with_proof):
                if with_proof:
                    self.assertEqual(copy_job(record("undo", self.before))[0], 0)
                sql(self.forward)
                self.assertNotEqual(sql(STATE), old)
                sql(self.undo)
                self.assertEqual(sql(STATE), old)

    def test_older_records(self) -> None:
        saved = record("saved", self.before)
        self.assertEqual(copy_job(saved)[0], 0)
        sql(self.forward)
        self.assertEqual(copy_job(saved, record("new", self.after))[0], 0)
        for name, bad in (("never saved", record("never", self.before)),
                          ("not saved: MA-2", record("saved", self.before, why="changed since")),
                          ("is not the locked version", record("saved", "0" * 64))):
            with self.subTest(name):
                code, said = copy_job(saved, bad)
                self.assertEqual(code, 1, said)
                self.assertIn(name, said)
                self.assertIn("1 failed", said)


if __name__ == "__main__":
    unittest.main()
