#!/usr/bin/env python3
"""Every click test runs in exactly one part, and a part that is missing, skipped, cut off or red turns the size red.
Usage: python3 scripts/playbook/click_parts_test.py"""

import contextlib
import io
import json
import re
import sys
import tempfile
import unittest
from pathlib import Path

import click_parts as cp
from common import ROOT, load_yaml
from saas_screens import JOBS

SIZES = ("phone", "laptop")
COUNTS = {"a.spec.ts": 8, "b.spec.ts": 3, "flows/a.spec.ts": 1, "c.spec.ts": 5, cp.PICTURES: 30}


def report(counts: dict[str, int], went: str = "expected") -> dict:
    def spec(file: str, n: int) -> dict:
        return {"id": f"{file}-{n}", "file": file, "title": f"test {n}", "tests": [{"status": went}]}
    return {"stats": {"duration": 1000}, "suites": [
        {"title": f, "specs": [spec(f, 0)],
         "suites": [{"title": "group", "specs": [spec(f, n) for n in range(1, many)]}]} for f, many in counts.items()]}


ALL = cp.tests(report(COUNTS))


class Split(unittest.TestCase):
    def test_every_file_is_in_exactly_one_part(self) -> None:
        for of in range(1, len(COUNTS) + 1):
            with self.subTest(of):
                files = [f for part in cp.split(ALL, of) for f in part]
                self.assertEqual(sorted(files), sorted(COUNTS))

    def test_a_pattern_finds_its_own_file_only(self) -> None:
        paths = [f"/x/web/tests/e2e/{f}" for f in [*COUNTS, "aa.spec.ts", "a-spec.ts", "a.spec.tsx"]]
        found = [p for part in (1, 2, 3) for want in cp.pick(ALL, part, 3) for p in paths if re.search(want, p)]
        self.assertEqual(sorted(found), sorted(paths[:len(COUNTS)]))

    def test_a_part_with_nothing_to_do_is_refused(self) -> None:
        for part, of in ((6, 6), (0, 3), (4, 3)):  # with no files playwright would run them all
            with self.subTest(part), self.assertRaises(SystemExit):
                cp.pick(ALL, part, of)


class Check(unittest.TestCase):
    def setUp(self) -> None:
        self.parts = {f"phone-{i}": cp.tests(report({f: COUNTS[f] for f in files}))
                      for i, files in enumerate(cp.split(ALL, 3), 1)}

    def test_all_parts_green(self) -> None:
        self.assertEqual(cp.problems("success", ALL, self.parts), [])

    def test_a_second_try_is_green(self) -> None:
        self.parts["phone-1"][0]["went"] = "flaky"
        self.assertEqual(cp.problems("success", ALL, self.parts), [])

    def test_github_did_not_say_success(self) -> None:
        for said in ("failure", "cancelled", "skipped", ""):
            with self.subTest(said):
                self.assertEqual(len(cp.problems(said, ALL, self.parts)), 1)

    def test_a_missing_part(self) -> None:
        for name in list(self.parts):
            with self.subTest(name):
                left = {k: v for k, v in self.parts.items() if k != name}
                self.assertEqual(len(cp.problems("success", ALL, left)), len(self.parts[name]))

    def test_no_parts_and_no_list(self) -> None:
        self.assertEqual(len(cp.problems("success", ALL, {})), len(ALL))
        self.assertTrue(cp.problems("success", [], {}))

    def test_one_test_in_no_part(self) -> None:
        gone = self.parts["phone-2"].pop()
        self.assertEqual(cp.problems("success", ALL, self.parts), [f"ran in no part: {gone['name']}"])

    def test_one_test_in_two_parts(self) -> None:
        self.parts["phone-1"].append(self.parts["phone-2"][0])
        self.assertIn("ran in phone-1, phone-2: ", cp.problems("success", ALL, self.parts)[0])

    def test_a_test_that_did_not_pass(self) -> None:
        for went, said in (("skipped", "did not run"), ("unexpected", "failed"), ("other", "failed")):
            with self.subTest(went):
                self.parts["phone-3"][0]["went"] = went
                self.assertIn(said, cp.problems("success", ALL, self.parts)[0])

    def test_a_test_the_full_list_does_not_have(self) -> None:
        self.assertIn("not in the full list", cp.problems("success", ALL[1:], self.parts)[0])

    def test_the_exit_code(self) -> None:
        with tempfile.TemporaryDirectory() as tmp, contextlib.redirect_stdout(io.StringIO()):
            for i, files in enumerate(cp.split(ALL, 3), 1):
                (Path(tmp) / f"phone-{i}.json").write_text(json.dumps(report({f: COUNTS[f] for f in files})))
            self.assertEqual(cp.check("success", ALL, Path(tmp)), 0)
            self.assertEqual(cp.check("cancelled", ALL, Path(tmp)), 1)
            (Path(tmp) / "phone-2.json").unlink()
            self.assertEqual(cp.check("success", ALL, Path(tmp)), 1)


class Workflow(unittest.TestCase):
    def setUp(self) -> None:
        self.jobs = load_yaml(ROOT / ".github/workflows/web-ci.yml")["jobs"]

    def test_the_names_github_and_the_gate_ask_for(self) -> None:
        for size in SIZES:
            self.assertEqual([n for n, j in self.jobs.items() if j["name"] == JOBS[size]], [f"e2e-{size}"])

    def test_the_closing_job_always_runs_and_reads_its_own_size(self) -> None:
        for size in SIZES:  # GitHub counts a skipped required job as passed, so this one may never be skipped
            job = self.jobs[f"e2e-{size}"]
            plain = ("steps", "name", "runs-on", "timeout-minutes")
            self.assertEqual({k: v for k, v in job.items() if k not in plain}, {
                "needs": ["checks", f"clicks-{size}", "passed"], "if": "always()",
                "permissions": {"contents": "read", "actions": "read", "pull-requests": "read"},
                "env": {"SIZE": size, "RESULT": f"${{{{ needs.clicks-{size}.result }}}}",
                        "EARLIER": f"${{{{ needs.passed.outputs.{size} }}}}", "CHECKS": "${{ needs.checks.result }}"}})
            *_, judge, name, leave = job["steps"]
            self.assertEqual(set(judge), {"name", "run", "env"})
            self.assertEqual(judge["env"], {"GITHUB_TOKEN": "${{ github.token }}"})
            self.assertTrue(judge["run"].strip().endswith(
                'click_parts.py check --result "$RESULT" /tmp/all.json /tmp/clicks'))
            for after in (name, leave):  # they run only when the check above passed, and only name what passed
                self.assertTrue(after["if"].startswith("env.EARLIER == ''"))

    def test_both_sizes_run_the_same_parts(self) -> None:
        phone, laptop = (self.jobs[f"clicks-{size}"] for size in SIZES)
        self.assertEqual(phone["steps"], laptop["steps"])
        for size, job in zip(SIZES, (phone, laptop), strict=True):
            parts = job["strategy"]["matrix"]["part"]
            self.assertEqual(parts, list(range(1, len(parts) + 1)))
            self.assertEqual(set(job["strategy"]["matrix"]), {"part"})
            self.assertIs(job["strategy"]["fail-fast"], False)
            self.assertEqual((job["env"], job["needs"]), ({"SIZE": size}, ["checks", "passed"]))
            self.assertEqual(job["if"], f"needs.passed.outputs.{size} == ''")

    def test_nothing_in_the_file_lets_a_red_step_pass(self) -> None:
        self.assertNotIn("continue-on-error", str(self.jobs))
        runs = [s["run"] for s in self.jobs["clicks-phone"]["steps"] if "click_parts.py pick" in s.get("run", "")]
        self.assertEqual(len(runs), 1)
        self.assertNotIn("||", runs[0])


if __name__ == "__main__":
    unittest.main(argv=sys.argv[:1])
