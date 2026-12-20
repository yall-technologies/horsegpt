#!/usr/bin/env python3
"""Proves scripts/db_guard.py and the shape of .github/workflows/db-apply.yml (no database needed).
Usage: python3 scripts/db_guard_test.py"""
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import importlib.util

import yaml

HERE = Path(__file__).parent
_spec = importlib.util.spec_from_file_location("db_guard", HERE / "db_guard.py")
if _spec is None or _spec.loader is None:
    raise RuntimeError("could not load scripts/db_guard.py")
db_guard = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(db_guard)

WORKFLOW = HERE.parent / ".github/workflows/db-apply.yml"
OWNER = "yall-technologies"
NAME = "20261219_phase2_held"
BUNDLE = f"""# test bundle
bundle: {NAME}
apply_in_order:
  - file: migrations/20261219042000_one.sql
    undo: undo/UNDO_20261219042000_one.sql
  - file: migrations/20261219042100_two.sql
    undo: undo/UNDO_20261219042100_two.sql
"""


def good_env(bundle_dir: str) -> dict[str, str]:
    return {"DB_OWNER": OWNER, "GITHUB_EVENT_NAME": "workflow_dispatch", "GITHUB_REF": "refs/heads/main",
            "GITHUB_ACTOR": OWNER, "GITHUB_TRIGGERING_ACTOR": OWNER, "BUNDLE": NAME,
            "CONFIRM": f"APPLY {NAME}", "BUNDLE_DIR": bundle_dir, "SOURCE_REF": "main"}


class Guard(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self.tmp.name)
        (self.dir / f"{NAME}.yaml").write_text(BUNDLE)
        self.env = good_env(self.tmp.name)

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def refused(self, needle: str, **changes: str) -> None:
        with self.assertRaises(db_guard.Refused) as e:
            db_guard.main({**self.env, **changes})
        self.assertIn(needle, str(e.exception))

    def test_owner_on_main_with_the_typed_bundle_passes_and_sets_expected(self) -> None:
        out = self.dir / "github_env"
        self.assertEqual(db_guard.main({**self.env, "GITHUB_ENV": str(out)}), 0)
        self.assertEqual(out.read_text(), "EXPECTED=20261219042000_one.sql,20261219042100_two.sql\n")

    def test_refuses_any_other_account(self) -> None:
        self.refused("only yall-technologies", GITHUB_ACTOR="someone-else", GITHUB_TRIGGERING_ACTOR="someone-else")

    def test_refuses_a_re_run_by_another_account(self) -> None:
        self.refused("GITHUB_TRIGGERING_ACTOR", GITHUB_TRIGGERING_ACTOR="claude[bot]")

    def test_refuses_any_branch_but_main(self) -> None:
        self.refused("from main", GITHUB_REF="refs/heads/wip/phase2-chat-ai")
        self.refused("from main", GITHUB_REF="refs/tags/main")

    def test_refuses_anything_but_a_hand_start(self) -> None:
        self.refused("started by hand", GITHUB_EVENT_NAME="push")

    def test_refuses_with_no_owner_set(self) -> None:
        self.refused("DB_OWNER", DB_OWNER="")

    def test_refuses_a_confirmation_that_is_not_exact(self) -> None:
        for typed in ("", "APPLY", "apply " + NAME, f"APPLY {NAME}x", "APPLY 20261219_other", "yes"):
            self.refused("typed exactly", CONFIRM=typed)

    def test_refuses_a_bundle_that_is_not_on_the_branch(self) -> None:
        self.refused("no bundle file", BUNDLE="20261219_missing", CONFIRM="APPLY 20261219_missing")

    def test_refuses_a_bad_bundle_name(self) -> None:
        self.refused("not a bundle name", BUNDLE="../../etc/x", CONFIRM="APPLY ../../etc/x")

    def test_refuses_a_bundle_that_names_another_bundle(self) -> None:
        (self.dir / f"{NAME}.yaml").write_text(BUNDLE.replace(f"bundle: {NAME}", "bundle: 20261219_other"))
        self.refused("does not name itself")

    def test_refuses_a_bundle_with_no_files(self) -> None:
        (self.dir / f"{NAME}.yaml").write_text(f"bundle: {NAME}\napply_in_order: []\n")
        self.refused("lists no change files")

    def test_refuses_a_bundle_out_of_order(self) -> None:
        swapped = BUNDLE.replace("042000_one", "TMP").replace("042100_two", "042000_one").replace("TMP", "042100_two")
        (self.dir / f"{NAME}.yaml").write_text(swapped)
        self.refused("out of order")

    def test_source_ref_is_main_or_the_bundles_own_branch(self) -> None:
        self.refused("must be main", SOURCE_REF="wip/phase2-chat-ai")  # bundle names no branch
        self.refused("must be main", SOURCE_REF="")
        branched = BUNDLE.replace("apply_in_order", "branch: wip/phase2-chat-ai\napply_in_order")
        (self.dir / f"{NAME}.yaml").write_text(branched)
        self.assertEqual(db_guard.main({**self.env, "SOURCE_REF": "wip/phase2-chat-ai"}), 0)
        self.assertEqual(db_guard.main({**self.env, "SOURCE_REF": "main"}), 0)
        self.refused("must be main", SOURCE_REF="some/other-branch")
        self.refused("must be main", SOURCE_REF="wip/phase2-chat-ai-evil")

    def test_command_line_refusal_exits_1(self) -> None:
        env = {**self.env, "GITHUB_ACTOR": "someone-else", "PATH": "/usr/bin:/bin"}
        r = subprocess.run(
            [sys.executable, str(HERE / "db_guard.py")],
            env=env,
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(r.returncode, 1)
        self.assertIn("REFUSED", r.stderr)


class Workflow(unittest.TestCase):
    """The workflow file itself: hand start only, no paid approval rule needed, guard before every secret."""

    def setUp(self) -> None:
        self.text = WORKFLOW.read_text()
        self.flow = yaml.safe_load(self.text)

    def test_only_started_by_hand_with_the_bundle_and_confirmation(self) -> None:
        triggers = self.flow[True]  # yaml reads the key "on" as True
        self.assertEqual(list(triggers), ["workflow_dispatch"])
        inputs = triggers["workflow_dispatch"]["inputs"]
        self.assertTrue(inputs["bundle"]["required"])
        self.assertTrue(inputs["confirm"]["required"])
        self.assertNotIn("expected", inputs)  # the bundle file decides the files, not a typed list
        self.assertEqual(self.flow["env"]["DB_OWNER"], OWNER)

    def test_does_not_depend_on_required_reviewers(self) -> None:
        self.assertNotIn("required_reviewers", self.text)
        self.assertNotIn("protection_rules", self.text)

    def test_order_is_plan_backup_apply_match(self) -> None:
        jobs = self.flow["jobs"]
        self.assertEqual(jobs["backup"]["needs"], "plan")
        self.assertEqual(jobs["apply"]["needs"], ["plan", "backup"])  # plan too: it hands over the pinned commit
        self.assertEqual(jobs["match"]["needs"], ["plan", "apply"])
        for name, job in jobs.items():  # any job reading needs.plan.outputs must list plan, or the value is empty
            if "needs.plan.outputs" in str(job):
                self.assertIn("plan", job["needs"], name)
        names = [s.get("name", "") for s in jobs["apply"]["steps"]]
        self.assertLess(names.index("Dry run (rolled back)"), names.index("Apply in order and record"))

    def test_every_job_that_reads_a_secret_runs_the_guard_first(self) -> None:
        for name, job in self.flow["jobs"].items():
            if "steps" not in job:
                continue
            steps = [yaml.safe_dump(s) for s in job["steps"]]
            uses_secret = [i for i, s in enumerate(steps) if "secrets." in s]
            if not uses_secret:
                continue
            guard = [i for i, s in enumerate(steps) if "scripts/db_guard.py" in s]
            self.assertTrue(guard, f"job {name} reads a secret with no guard")
            self.assertLess(guard[0], uses_secret[0], f"job {name} reads a secret before its guard")
            self.assertEqual(job.get("environment"), "db-live", f"job {name} must take its secrets from db-live")

    def test_every_job_uses_the_one_pinned_commit(self) -> None:
        jobs = self.flow["jobs"]
        self.assertIn("sha", jobs["plan"]["outputs"])
        for name in ("apply", "match"):
            src = [s for s in jobs[name]["steps"] if s.get("with", {}).get("path") == "src"]
            self.assertEqual(src[0]["with"]["ref"], "${{ needs.plan.outputs.sha }}", name)
        self.assertEqual(self.flow["env"]["SOURCE_REF"], "${{ inputs.source_ref }}")

    def test_secret_is_never_exposed_to_pull_requests(self) -> None:
        backup = yaml.safe_load((WORKFLOW.parent / "db-backup.yml").read_text())
        self.assertNotIn("pull_request", backup[True])
        self.assertIn("SUPABASE_DB_URL", self.text.splitlines()[1])  # note at the top
        restore = next(s for s in backup["jobs"]["backup"]["steps"] if "Restore" in s["name"])["run"]
        self.assertNotIn("restore.log 2>&1 || true", restore)
        self.assertIn("exit 1", restore)

    def test_inputs_never_pasted_into_a_shell_line(self) -> None:
        runs = re.findall(r"^\s*run:.*$", self.text, re.MULTILINE)
        self.assertFalse([r for r in runs if "${{" in r], "inputs reach scripts only through env")


if __name__ == "__main__":
    unittest.main(verbosity=2)
