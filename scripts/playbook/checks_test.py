"""Unit tests for template, lock hashing, order fixture, live-DB refusal, and proof stages."""
import importlib
import os
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts" / "playbook"))
sys.path.insert(0, str(ROOT / "scripts" / "builder"))

common = importlib.import_module("common")
order = importlib.import_module("order")
template_check = importlib.import_module("template_check")
digest, playbooks, template = common.digest, common.playbooks, common.template
problems = template_check.problems
FIXTURE = str(ROOT / "scripts" / "playbook" / "fixtures" / "roadmap-order.json")


class Checks(unittest.TestCase):
    def setUp(self):
        order.FIXTURE = FIXTURE

    def tearDown(self):
        order.FIXTURE = None

    def test_every_playbook_matches_template(self):
        tpl = template()
        found = []
        for name, book in playbooks().items():
            found += problems(name, book, tpl)
        self.assertEqual(found, [])

    def test_hashes_are_stable(self):
        books = playbooks()
        self.assertIn("mini-app", books)
        self.assertEqual(len(digest(books["mini-app"])), 64)

    def test_fixture_has_e003_stories_and_done_live_is_not_active(self):
        rows = order.items(FIXTURE)
        ids = {i["id"] for i in rows}
        for n in ("S-0-03-01", "S-0-03-02"):
            self.assertIn(n, ids)
        done = next(i for i in rows if i["id"] == "S-0-04-99")
        self.assertEqual(done["status"], "DONE_LIVE")
        self.assertIsNone(order.order_problem("S-0-03-01"))
        self.assertIsNotNone(order.order_problem("S-0-03-02"))

    def test_readonly_url_is_preferred_over_local_database_url(self):
        saved = {k: os.environ.get(k) for k in ("SUPABASE_DB_URL_READONLY", "DATABASE_URL")}
        os.environ["SUPABASE_DB_URL_READONLY"] = "postgresql://readonly.example/live"
        os.environ["DATABASE_URL"] = "postgresql://postgres:postgres@localhost:5432/postgres"
        try:
            self.assertEqual(order.db_url(), "postgresql://readonly.example/live")
        finally:
            for key, value in saved.items():
                if value is None:
                    os.environ.pop(key, None)
                else:
                    os.environ[key] = value

    def test_missing_database_refuses_seed_fallback(self):
        order.FIXTURE = None
        saved = {k: os.environ.pop(k) for k in (
            "SUPABASE_DB_URL_READONLY", "SUPABASE_DB_URL", "DATABASE_URL", "DB_URL", "PLAYBOOK_ORDER_FIXTURE"
        ) if k in os.environ}
        try:
            with self.assertRaises(order.OrderError) as caught:
                order.items()
            self.assertIn("refusing to invent status from the seed SQL", str(caught.exception))
        finally:
            os.environ.update(saved)

    def test_order_requires_a_named_item(self):
        self.assertIsNotNone(order.order_problem(None))

    def test_template_script_exits_zero(self):
        run = subprocess.run([sys.executable, str(ROOT / "scripts/playbook/template_check.py")],
                             cwd=ROOT, capture_output=True, text=True)
        self.assertEqual(run.returncode, 0, run.stdout + run.stderr)

    def test_default_proof_check_fails_on_missing_inspector(self):
        run = subprocess.run(
            [sys.executable, str(ROOT / "scripts/playbook/proof_check.py"),
             "--base", "origin/main", "--branch", "feat/e-0-03-playbooks-proof", "--fixture", FIXTURE],
            cwd=ROOT, capture_output=True, text=True)
        self.assertNotEqual(run.returncode, 0, run.stdout + run.stderr)
        self.assertIn("MA-12", run.stdout)
        self.assertNotIn("0 problems", run.stdout)

    def test_pr_stage_defers_before_merge_and_fails_missing_builder_step(self):
        run = subprocess.run(
            [sys.executable, str(ROOT / "scripts/playbook/proof_check.py"), "--stage", "pr",
             "--base", "origin/main", "--branch", "feat/e-0-03-playbooks-proof", "--fixture", FIXTURE],
            cwd=ROOT, capture_output=True, text=True)
        self.assertEqual(run.returncode, 0, run.stdout + run.stderr)
        self.assertIn("AWAITING_MERGE_GATE", run.stdout)
        self.assertIn("MA-12", run.stdout)
        self.assertIn("AWAITING_MERGE_GATE", run.stdout)
        self.assertNotIn(", 0 problems", run.stdout)

    def test_pr_stage_fails_when_a_builder_in_pr_step_is_missing(self):
        proof_check = importlib.import_module("proof_check")
        book = playbooks()["mini-app"]
        record = {
            "playbook_hash": common.lock()["hashes"]["mini-app"],
            "steps": {st["id"]: {"status": "done", "evidence": [{"kind": k, "ref": "x"} for k in st["must_leave"]]}
                      for st in book["steps"]},
        }
        record["steps"]["MA-4"] = {"status": "missing"}
        probs, awaiting = proof_check.step_problems(
            "mini-app", record, template()["evidence_kinds"], ["web/src/features/admin-studio/x.ts"], stage="pr")
        self.assertTrue(any("MA-4" in p for p in probs), probs)
        self.assertFalse(any("MA-4" in p for p in awaiting), awaiting)


if __name__ == "__main__":
    unittest.main()
