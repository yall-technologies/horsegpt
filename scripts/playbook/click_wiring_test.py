#!/usr/bin/env python3
"""web-ci.yml uses the answer of click_reuse.py the safe way round, and nothing else in it can be left out.
Usage: python3 scripts/playbook/click_wiring_test.py"""

import contextlib
import io
import os
import re
import subprocess
import tempfile
import unittest
from datetime import datetime
from pathlib import Path
from unittest import mock

import click_reuse as cr
import click_reuse_test
from common import ROOT, load_yaml

FAST = {"lint-src": ("npx eslint src --concurrency=4",), "lint-app": ("npx eslint app --concurrency=4",),
        "lint-rest": ("npx eslint . --ignore-pattern 'src/**' --ignore-pattern 'app/**' --concurrency=4",),
        "unit": ("npm run test:unit",),
        "types": ("npx next typegen", "node ../scripts/playbook/types_side_by_side.mjs"),
        "app": ("npm run build",), "database": ("python3 ../scripts/playbook/click_database.py start",)}
ROWS = {"rls-parts": ("python3 ../scripts/playbook/rls_parts.py ${{ matrix.part }} 4",),
        "rls-rest": ("node scripts/rls-test.mjs", "node scripts/rls-test/new-member-download.mjs",
                     "npm run test:contract", "npm run test:mock")}
CLOSING = {"checks": FAST, "rls": ROWS}  # each is one required check, red unless all of its jobs passed
NOTE = 'echo "${ImageOS:+${ImageVersion:+$ImageOS-$ImageVersion}}" > '


def there(words: str, folder: str) -> str:
    """The same commands with their files in this folder."""
    return re.sub(r"\B/tmp(?=/)", folder, words)


class Wiring(unittest.TestCase):
    def setUp(self) -> None:
        self.text = (ROOT / cr.WORKFLOW).read_text()
        self.file = load_yaml(ROOT / cr.WORKFLOW)
        self.jobs = self.file["jobs"]

    def test_the_short_checks_run_on_every_push_whatever_was_reused(self) -> None:
        for name, wanted in (FAST | ROWS).items():
            job = self.jobs[name]
            self.assertFalse({"if", "needs", "continue-on-error", "concurrency"} & set(job), name)
            for step in job["steps"]:
                self.assertFalse({"if", "continue-on-error"} & set(step), step)
            runs = [s.get("run") for s in job["steps"]]
            for words in wanted:
                self.assertEqual(runs.count(words), 1, words)

    def test_the_required_short_checks_ask_only_their_own_jobs(self) -> None:
        for name, parts in CLOSING.items():
            self.assertEqual((self.jobs[name]["needs"], self.jobs[name]["if"]), (list(parts), "always()"))
            self.assertNotIn("passed", str(self.jobs[name]["steps"][0]["env"]))

    def test_the_row_security_jobs_really_build_their_database(self) -> None:
        env = {s["run"]: s.get("env", {}) for n in ROWS for s in self.jobs[n]["steps"] if "run" in s}
        for words in (ROWS["rls-parts"][0], ROWS["rls-rest"][0]):
            self.assertEqual(env[words].get("APPLY_MIGRATIONS"), "1")
        for words in (w for wanted in ROWS.values() for w in wanted):
            self.assertRegex(env[words].get("DATABASE_URL", ""), r"^postgresql://\S+@localhost:")

    def test_every_pull_request_starts_them_and_a_push_stops_only_its_own_older_run(self) -> None:
        """The whole older run stops at once, so its click tests can't start late and stop the newer ones."""
        self.assertIsNone(self.file[True]["pull_request"])  # yaml reads the word "on" as true
        self.assertEqual(self.file["concurrency"], {
            "group": "${{ github.workflow }}-${{ github.event.pull_request.number || github.ref }}",
            "cancel-in-progress": "${{ github.ref != 'refs/heads/main' }}"})
        self.assertFalse([n for n, j in self.jobs.items() if "concurrency" in j])

    def test_the_look_for_an_earlier_run_holds_nothing_up(self) -> None:
        job = self.jobs["passed"]
        self.assertNotIn("needs", job)  # it runs beside the fast checks
        limit = int(re.search(r"^timeout (\d+) python3 \S+/click_reuse\.py find ", job["steps"][-1]["run"], re.M)[1])
        self.assertLess(limit, job["timeout-minutes"] * 60 / 2)

    def test_a_look_that_fails_or_is_cut_off_runs_every_test(self) -> None:
        words = self.jobs["passed"]["steps"][-1]["run"]
        for ends, wanted in (("echo phone=7; echo laptop=", "phone=7\nlaptop=\n"), ("echo phone=7; exit 1", ""),
                             ("echo phone=7; exit 124", "")):
            with self.subTest(ends), tempfile.TemporaryDirectory() as tmp:
                fake = f"python3() {{ echo '[]'; }}\ntimeout() {{ ( {ends} ); }}\n"
                env = {"PATH": os.environ["PATH"], "GITHUB_OUTPUT": f"{tmp}/out", "BASE": "x"}
                subprocess.run(["bash", "-e", "-c", fake + there(words, tmp)], check=True, env=env,
                               capture_output=True)
                self.assertEqual((Path(tmp) / "out").read_text(), wanted)

    def test_all_the_rules_for_reuse_are_tested_before_the_look(self) -> None:
        job = self.jobs["passed"]
        self.assertFalse({"if", "continue-on-error"} & set(job))
        tests = [s for s in job["steps"] if "_test.py" in str(s.get("run"))]
        self.assertEqual(len(tests), 1)
        self.assertEqual(tests[0]["run"].split("\n"), [
            *(f"python3 scripts/playbook/click_{name}_test.py" for name in ("reuse", "pull", "wiring")), ""])
        self.assertEqual(set(tests[0]), {"name", "run"})  # so no if and no going on after red
        self.assertLess(job["steps"].index(tests[0]), len(job["steps"]) - 1)

    def test_nothing_from_outside_git_can_steer_the_tests(self) -> None:
        for used in re.findall(r"uses: (\S+)", self.text):
            self.assertRegex(used, r"@[0-9a-f]{40}$")
        self.assertNotRegex(self.text, r"\$\{\{[^}]*\b(?:vars|secrets|inputs)\b")

    def test_no_click_test_can_read_a_proof_paper(self) -> None:
        """Nor can the build, the list of tests or the data they start with."""
        for job in ("app", "database", *(f"{word}-{size}" for size in cr.JOBS for word in ("clicks", "e2e"))):
            fetch, gone = self.jobs[job]["steps"][:2]
            self.assertIn("actions/checkout@", fetch["uses"])
            self.assertEqual((gone["run"], gone["working-directory"]), (f"rm -rf {cr.PAPERS.rstrip('/')}", "."))
            self.assertNotIn("if", gone)
            self.assertNotIn("actions/checkout@", str(self.jobs[job]["steps"][2:]))

    def test_each_job_that_asks_about_the_earlier_run_may_read_its_pull_requests(self) -> None:
        for job in ("passed", *(f"e2e-{size}" for size in cr.JOBS)):
            self.assertEqual(self.jobs[job]["permissions"],
                             {"contents": "read", "actions": "read", "pull-requests": "read"})

    def test_each_click_machine_makes_the_lists_git_leaves_out(self) -> None:
        said = (ROOT / "scripts/playbook/click_app.sh").read_text().splitlines()
        makes = next(i for i, line in enumerate(said) if re.fullmatch(r"npm run -s apps(?: +#.*)?", line))
        self.assertLess(makes, next(i for i, line in enumerate(said) if line.startswith("npm run start")))

    def test_the_tests_are_left_out_only_with_a_run_number(self) -> None:
        for size in cr.JOBS:
            job = self.jobs[f"clicks-{size}"]
            self.assertEqual(job["if"], f"needs.passed.outputs.{size} == ''")
            self.assertEqual(job["needs"], [*FAST, "passed"])

    def test_the_required_checks_always_look_at_the_reports(self) -> None:
        for size in cr.JOBS:
            job = self.jobs[f"e2e-{size}"]
            self.assertEqual((job["if"], job["name"]), ("always()", cr.JOBS[size]))
            check = [s for s in job["steps"] if "click_parts.py check" in str(s.get("run"))]
            self.assertEqual(len(check), 1)
            self.assertNotIn("if", check[0])
            self.assertNotIn("continue-on-error", str(job))

    def result(self, **env: str) -> int:
        """Runs the closing step's own words, with the report check swapped for one that passes only on success, and the
        question whether the earlier run may still stand in answered by STILL."""
        words = next(s["run"] for s in self.jobs["e2e-phone"]["steps"] if "click_parts.py check" in str(s.get("run")))
        head, _, _ = words.replace("${{ github.repository }}", "x/y").rpartition("mkdir -p")
        asked = "../scripts/playbook/click_reuse.py still --size phone --run 7"
        head = f'python3() {{ [ "$*" = "{asked}" ] && [ "$STILL" = yes ]; }}\n{head}'
        env = {"SIZE": "phone", "STILL": "yes"} | env
        done = subprocess.run(["bash", "-e", "-c", head + '[ "$RESULT" = success ]'], capture_output=True, env=env)
        return done.returncode

    def test_what_the_closing_step_makes_of_each_result(self) -> None:
        for result, checks, earlier, green in (
                ("success", "success", "", True), ("skipped", "success", "7", True), ("skipped", "success", "", False),
                ("skipped", "failure", "7", False), ("skipped", "cancelled", "7", False),
                ("failure", "success", "7", False), ("cancelled", "success", "7", False), ("", "success", "7", False)):
            with self.subTest(result=result, checks=checks, earlier=earlier):
                self.assertEqual(self.result(RESULT=result, CHECKS=checks, EARLIER=earlier) == 0, green)

    def test_the_closing_step_asks_again_whether_the_run_may_stand_in(self) -> None:
        good = {"RESULT": "skipped", "CHECKS": "success", "EARLIER": "7"}
        self.assertEqual(self.result(**good), 0)
        self.assertNotEqual(self.result(**good, STILL="no"), 0)
        self.assertEqual(self.result(RESULT="success", CHECKS="success", EARLIER="", STILL="no"), 0)

    def test_a_reused_run_leaves_no_name(self) -> None:
        for size in cr.JOBS:
            left = [s for s in self.jobs[f"e2e-{size}"]["steps"] if "PASSED" in str(s)]
            self.assertEqual([s["if"] for s in left], ["env.EARLIER == ''", "env.EARLIER == '' && env.PASSED != ''"])

    def test_the_reports_and_pictures_come_from_the_same_run(self) -> None:
        for size in cr.JOBS:
            fetched = {s["with"]["pattern"]: s["with"] for s in self.jobs[f"e2e-{size}"]["steps"]
                       if "pattern" in s.get("with", {})}
            self.assertEqual(sorted(fetched), [f"{w}-${{{{ env.SIZE }}}}-[0-9]*" for w in ("clicks", "pictures")])
            for one in fetched.values():
                self.assertEqual(one["run-id"], "${{ env.EARLIER || github.run_id }}")

    def test_each_part_notes_the_image_that_it_the_build_and_the_data_were_made_on(self) -> None:
        plan = Path(__file__).with_name("click_plan.sh").read_text()
        self.assertIn(NOTE + '"$1/made-on.machine"', plan)
        kept = " ".join(s.get("run", "") for s in self.jobs["database"]["steps"])
        self.assertRegex(kept, re.escape(NOTE) + r"\S+/db/made-on\.machine")
        words = next(s["run"] for s in self.jobs["clicks-phone"]["steps"] if s.get("name") == "Note the machine image")
        same = "ubuntu24-1.2"
        for os_name, version, built, data, noted in (
                ("ubuntu24", "1.2", same, same, same), ("ubuntu24", "", "", "", ""), ("", "1.2", "", "", ""),
                ("ubuntu24", "1.2", "ubuntu24-1.3", same, ""), ("ubuntu24", "1.2", same, "ubuntu24-1.3", ""),
                ("ubuntu24", "1.2", "", same, ""), ("ubuntu24", "1.2", "ubuntu24-1.3", "ubuntu24-1.3", "")):
            with self.subTest(version=version, built=built, data=data), tempfile.TemporaryDirectory() as tmp:
                for folder, made_on in (("plan", built), ("db", data)):
                    (Path(tmp) / folder).mkdir()
                    (Path(tmp) / folder / "made-on.machine").write_text(made_on + "\n")
                env = {"PATH": os.environ["PATH"], "ImageOS": os_name, "ImageVersion": version, "SIZE": "phone",
                       "PART": "1"}
                subprocess.run(["bash", "--norc", "-eu", "-c", there(words, tmp)], check=True, env=env)
                self.assertEqual((Path(tmp) / "clicks/phone-1.machine").read_text().strip(), noted)


class Still(click_reuse_test.Earlier):
    """What the closing step is told, days or minutes after the earlier run was found."""

    def still(self) -> int:
        with mock.patch("sys.argv", ["x", "still", "--size", "phone", "--run", "7"]), \
                contextlib.redirect_stdout(io.StringIO()):
            return cr.main()

    def test_a_re_run_of_the_closing_check_alone_is_refused(self) -> None:
        self.assertEqual(self.still(), 0)
        for attempt in ("2", "3", ""):
            with self.subTest(attempt), mock.patch.dict(os.environ, {"GITHUB_RUN_ATTEMPT": attempt}):
                self.assertEqual(self.still(), 1)

    def test_twelve_hours_or_midnight_passed_since(self) -> None:
        for began, now, ends in (("2026-12-29T08:00:00Z", "2026-12-29T19:59:00Z", 0),
                                 ("2026-12-29T08:00:00Z", "2026-12-29T20:00:00Z", 1),
                                 ("2026-12-29T23:50:00Z", "2026-12-30T00:01:00Z", 1),
                                 ("2026-12-26T19:00:00Z", "2026-12-29T19:30:00Z", 1)):
            with self.subTest(now):
                self.runs[7]["created_at"], self.now = began, datetime.fromisoformat(now)
                self.assertEqual(self.still(), ends)

    def test_its_branch_got_a_pull_request_into_another_branch_since(self) -> None:
        good, self.events[4] = self.pulls, []
        away, gone = self.a_pull(4, "other"), self.a_pull(4, "other", state="closed")
        for pulls, events in (([*good, away], []), ([*good, gone], []),
                              (good, ["base_ref_changed"]), (good, ["automatic_base_change_succeeded"])):
            with self.subTest(pulls=len(pulls), events=events):
                self.pulls, self.events[3] = pulls, events
                self.assertEqual(self.still(), 1)

    def test_the_earlier_run_was_started_again_or_github_is_silent(self) -> None:
        good = dict(self.runs[7])
        for now in ({"status": "in_progress", "conclusion": None}, {"conclusion": "failure"}):
            with self.subTest(now):
                self.runs[7] = good | now
                self.assertEqual(self.still(), 1)
        self.runs[7] = good
        fine = [good, {"jobs": self.jobs[7]}, self.pulls[0], self.pulls, []]
        for answers, ends in (([OSError, *fine], 0), ([OSError] * cr.TRIES, 1)):
            with self.subTest(ends), mock.patch.object(cr, "ask", side_effect=answers):
                self.assertEqual(self.still(), ends)


if __name__ == "__main__":
    unittest.main()
