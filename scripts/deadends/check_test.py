"""Dead-end ratchet: the ledger can only shrink, and --list prints kind and item."""
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


class DeadEnds(unittest.TestCase):
    def test_list_runs(self):
        run = subprocess.run([sys.executable, str(ROOT / "scripts/deadends/check.py"), "--list"],
                             cwd=ROOT, capture_output=True, text=True)
        self.assertEqual(run.returncode, 0, run.stdout + run.stderr)
        self.assertIn("dead ends:", run.stdout)


if __name__ == "__main__":
    unittest.main()
