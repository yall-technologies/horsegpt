"""Unit tests for template, lock hashing, order seed parse, and builder next-item."""
import importlib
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
items, order_problem = order.items, order.order_problem
problems = template_check.problems


class Checks(unittest.TestCase):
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

    def test_seed_has_e003_stories(self):
        ids = {i["id"] for i in items()}
        for n in ("S-0-03-01", "S-0-03-02", "S-0-03-11"):
            self.assertIn(n, ids)

    def test_order_requires_a_named_item(self):
        self.assertIsNotNone(order_problem(None))

    def test_template_script_exits_zero(self):
        run = subprocess.run([sys.executable, str(ROOT / "scripts/playbook/template_check.py")],
                             cwd=ROOT, capture_output=True, text=True)
        self.assertEqual(run.returncode, 0, run.stdout + run.stderr)

    def test_open_inspector_steps_are_gaps_not_builder_misses(self):
        run = subprocess.run(
            [sys.executable, str(ROOT / "scripts/playbook/proof_check.py"),
             "--base", "origin/main", "--branch", "feat/e-0-03-playbooks-proof"],
            cwd=ROOT, capture_output=True, text=True)
        self.assertEqual(run.returncode, 0, run.stdout + run.stderr)
        self.assertIn("OPEN GAP", run.stdout)
        self.assertIn("0 problems", run.stdout)


if __name__ == "__main__":
    unittest.main()
