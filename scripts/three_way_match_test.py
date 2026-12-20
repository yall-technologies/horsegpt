"""Three-way match lists origin/main's change files when HEAD is a pull request."""
import importlib.util
import os
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("three_way_match", ROOT / "scripts" / "three_way_match.py")
if SPEC is None or SPEC.loader is None:
    raise RuntimeError("cannot load scripts/three_way_match.py")
mod = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(mod)


class ThreeWay(unittest.TestCase):
    def test_origin_main_has_the_applied_files(self):
        main_files = mod.file_versions("origin/main")
        tree_files = mod.file_versions()
        self.assertGreaterEqual(len(tree_files), len(main_files))
        self.assertTrue(set(main_files).issubset(set(tree_files)))

    def test_pr_head_is_not_main(self):
        head = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
        main = subprocess.check_output(["git", "rev-parse", "origin/main"], cwd=ROOT, text=True).strip()
        if head == main:
            self.skipTest("running on main")
        self.assertTrue(set(mod.file_versions("origin/main")).issubset(set(mod.file_versions())))

    def test_missing_secrets_are_not_ready(self):
        saved = {k: os.environ.pop(k) for k in (
            "VERCEL_TOKEN", "VERCEL_PROJECT_ID", "VERCEL_TEAM_ID", "SUPABASE_DB_URL_READONLY"
        ) if k in os.environ}
        try:
            self.assertFalse(mod.secrets_ready())
        finally:
            os.environ.update(saved)


if __name__ == "__main__":
    unittest.main()
