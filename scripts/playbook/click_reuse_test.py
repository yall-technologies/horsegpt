#!/usr/bin/env python3
"""An earlier green run stands in only for exactly the same files, tools and screens. Everything else runs again.
Usage: python3 scripts/playbook/click_reuse_test.py"""

import subprocess
import unittest
from datetime import UTC, datetime, timedelta

import click_reuse as cr
from common import ROOT, load_yaml

NOW = datetime(2026, 12, 29, 12, tzinfo=UTC)
FILES = "\n".join(("100644 blob aa\tweb/app/page.tsx", "100644 blob bb\t.blueprint/proof/mini-app/x.yaml",
                   "100644 blob cc\tAGENTS.yaml"))


class Key(unittest.TestCase):
    def of(self, files: str = FILES, size: str = "phone", screens: str = '["/", "/barn"]') -> str:
        return cr.key(size, screens, files)

    def test_proof_papers_do_not_count(self) -> None:
        self.assertEqual(self.of(), self.of(FILES.replace("blob bb", "blob b2")))
        self.assertEqual(self.of(), self.of(FILES + "\n100644 blob dd\t.blueprint/proof/new.yaml"))

    def test_everything_else_counts(self) -> None:
        for other in (FILES.replace("blob aa", "blob a2"), FILES.replace("blob cc", "blob c2"),
                      FILES.replace("100644 blob aa", "100755 blob aa"), FILES + "\n100644 blob dd\tweb/new.ts",
                      FILES.replace("app/page", "app/other"), FILES + "\n100644 blob dd\tx/.blueprint/proof/a",
                      FILES + "\n100644 blob dd\t.blueprint/proofs.yaml"):
            with self.subTest(other):
                self.assertNotEqual(self.of(), self.of(other))

    def test_size_and_screens_count(self) -> None:
        self.assertNotEqual(self.of(), self.of(size="laptop"))
        self.assertNotEqual(self.of(), self.of(screens='["/"]'))
        self.assertEqual(self.of(), self.of(screens='["/barn", "/"]'))

    def test_no_files_is_an_error(self) -> None:
        with self.assertRaises(ValueError):
            self.of("")


class Find(unittest.TestCase):
    def setUp(self) -> None:
        self.found = {"name": "n", "created_at": (NOW - timedelta(hours=1)).isoformat(), "expired": False,
                      "workflow_run": {"id": 7, "repository_id": 1, "head_repository_id": 1}}
        self.run = {"path": cr.WORKFLOW, "head_sha": "abc"}
        self.jobs = [{"name": cr.JOBS["phone"], "conclusion": "success"},
                     {"name": cr.JOBS["laptop"], "conclusion": "failure"}]
        self.tools = True

    def get(self, path: str) -> dict:
        if path.startswith("actions/artifacts?"):
            return {"artifacts": [self.found]}
        return {"jobs": self.jobs} if "/jobs" in path else self.run

    def answer(self, size: str = "phone") -> int | None:
        return cr.find("n", size, self.get, lambda sha: self.tools and sha == "abc", NOW)

    def test_the_same_green_run_is_found(self) -> None:
        self.assertEqual(self.answer(), 7)

    def test_the_other_size_was_red(self) -> None:
        self.assertIsNone(self.answer("laptop"))

    def test_other_name(self) -> None:
        self.found["name"] = "n2"
        self.assertIsNone(self.answer())

    def test_gone_or_too_old(self) -> None:
        self.found["expired"] = True
        self.assertIsNone(self.answer())
        self.found |= {"expired": False, "created_at": (NOW - timedelta(hours=25)).isoformat()}
        self.assertIsNone(self.answer())

    def test_a_copy_of_the_repository(self) -> None:
        for ids in ({"head_repository_id": 2}, {"repository_id": None, "head_repository_id": None}):
            with self.subTest(ids):
                self.found["workflow_run"] = {"id": 7, "repository_id": 1, "head_repository_id": 1} | ids
                self.assertIsNone(self.answer())

    def test_another_workflow_or_other_tools(self) -> None:
        self.run["path"] = ".github/workflows/mine.yml"
        self.assertIsNone(self.answer())
        self.run["path"], self.tools = cr.WORKFLOW, False
        self.assertIsNone(self.answer())

    def test_cancelled_running_missing_or_doubled_job(self) -> None:
        good = self.jobs[0]
        for jobs in ([good | {"conclusion": "cancelled"}], [good | {"conclusion": None}], [], [good, good],
                     [good | {"conclusion": "skipped"}]):
            with self.subTest(jobs):
                self.jobs = jobs
                self.assertIsNone(self.answer())


class Wiring(unittest.TestCase):
    """web-ci.yml uses the answer the safe way round."""

    def setUp(self) -> None:
        self.jobs = load_yaml(ROOT / cr.WORKFLOW)["jobs"]

    def test_the_tests_are_left_out_only_with_a_run_number(self) -> None:
        for size in cr.JOBS:
            job = self.jobs[f"clicks-{size}"]
            self.assertEqual(job["if"], f"needs.passed.outputs.{size} == ''")
            self.assertIn("checks", job["needs"])

    def test_the_required_checks_always_look_at_the_reports(self) -> None:
        for size in cr.JOBS:
            job = self.jobs[f"e2e-{size}"]
            self.assertEqual((job["if"], job["name"]), ("always()", cr.JOBS[size]))
            check = [s for s in job["steps"] if "click_parts.py check" in str(s.get("run"))]
            self.assertEqual(len(check), 1)
            self.assertNotIn("if", check[0])
            self.assertNotIn("continue-on-error", str(job))

    def result(self, **env: str) -> int:
        """Runs the closing step's own words, with the report check swapped for one that passes only on success."""
        words = next(s["run"] for s in self.jobs["e2e-phone"]["steps"] if "click_parts.py check" in str(s.get("run")))
        head, _, _ = words.replace("${{ github.repository }}", "x/y").rpartition("mkdir -p")
        done = subprocess.run(["bash", "-e", "-c", head + '[ "$RESULT" = success ]'], capture_output=True, env=env)
        return done.returncode

    def test_what_the_closing_step_makes_of_each_result(self) -> None:
        for result, checks, earlier, green in (
                ("success", "success", "", True), ("skipped", "success", "7", True), ("skipped", "success", "", False),
                ("skipped", "failure", "7", False), ("skipped", "cancelled", "7", False),
                ("failure", "success", "7", False), ("cancelled", "success", "7", False), ("", "success", "7", False)):
            with self.subTest(result=result, checks=checks, earlier=earlier):
                self.assertEqual(self.result(RESULT=result, CHECKS=checks, EARLIER=earlier) == 0, green)

    def test_a_reused_run_leaves_no_name(self) -> None:
        for size in cr.JOBS:
            left = [s for s in self.jobs[f"e2e-{size}"]["steps"] if "PASSED" in str(s)]
            self.assertEqual([s["if"] for s in left], ["env.EARLIER == ''"] * 2)


if __name__ == "__main__":
    unittest.main()
