#!/usr/bin/env python3
"""Every click test runs in exactly one part, and a part that is missing, skipped, cut off or red turns the size red.
Usage: python3 scripts/playbook/click_parts_test.py"""

import contextlib
import io
import json
import os
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import click_parts as cp
import rls_parts
from common import ROOT, load_yaml
from saas_screens import JOBS

FAST = ("lint-src", "lint-app", "lint-rest", "unit", "types", "app", "database")
GREEN = " ".join(["success"] * len(FAST))
SIDE = Path(__file__).with_name("side.sh")
SIZES = ("phone", "laptop")
SAVERS = ("next-cache", "click-images")  # jobs that only save something for later runs
TIMES = {"a.spec.ts": 90, "c.spec.ts": 9}
COUNTS = {"a.spec.ts": 8, "b.spec.ts": 3, "flows/a.spec.ts": 1, "c.spec.ts": 5, cp.PICTURES: 30}

FAKE_FILES = 7
FAKE_TYPESCRIPT = """const bad = %s, files = [...Array(%d).keys()];
module.exports = { sys: { getCurrentDirectory: () => "" }, sortAndDeduplicateDiagnostics: (d) => d,
  formatDiagnostics: (d) => String(d), getParsedCommandLineOfConfigFile: () => ({ fileNames: files, errors: [] }),
  createProgram: () => ({ getSourceFiles: () => files, getConfigFileParsingDiagnostics: () => [],
    getOptionsDiagnostics: () => (bad === "whole app" ? [bad] : []), getSyntacticDiagnostics: () => [],
    getGlobalDiagnostics: () => [],
    getSemanticDiagnostics: (f) => { console.log("checked", f); return f === bad ? [f] : []; } }) };"""


def title(file: str, n: int) -> str:
    return f"{cp.PICTURE_TITLE if file == cp.PICTURES else 'test '}/{n}"


def report(counts: dict[str, int], went: str = "expected") -> dict:
    def spec(file: str, n: int) -> dict:
        return {"id": f"{file}-{n}", "file": file, "title": title(file, n), "tests": [{"status": went}]}
    return {"stats": {"duration": 1000}, "suites": [
        {"title": f, "specs": [spec(f, 0)],
         "suites": [{"title": "group", "specs": [spec(f, n) for n in range(1, many)]}]} for f, many in counts.items()]}


ALL = cp.tests(report(COUNTS))


def part_reports(of: int) -> dict[str, dict]:
    """What each part would report if it ran exactly its share."""
    out = {}
    for i, work in enumerate(cp.split(ALL, of, TIMES), 1):
        full = report({f: COUNTS[f] for f in {f for f, _ in work}})
        mine = {title for _, title in work if title}
        for suite in full["suites"]:
            for s in (suite, *suite["suites"]):
                s["specs"] = [x for x in s["specs"] if x["file"] != cp.PICTURES or x["title"] in mine]
        out[f"phone-{i}"] = full
    return out


class Split(unittest.TestCase):
    def test_every_test_is_in_exactly_one_part(self) -> None:
        for of in range(1, 9):
            with self.subTest(of):
                ran = [t["id"] for r in part_reports(of).values() for t in cp.tests(r)]
                self.assertEqual(sorted(ran), sorted(t["id"] for t in ALL))

    def test_only_the_pictures_are_dealt_out_one_by_one(self) -> None:
        parts = cp.split(ALL, 8, TIMES)
        for file in COUNTS:
            holders = sum(any(f == file for f, _ in p) for p in parts)
            self.assertGreater(holders, 1) if file == cp.PICTURES else self.assertEqual(holders, 1)

    def test_a_part_has_time_to_run_its_longest_file_again(self) -> None:
        files = {f"{n}.spec.ts": 60 if n < 2 else 10 for n in range(14)}
        listed = cp.tests(report(dict.fromkeys(files, 1)))
        for work in cp.split(listed, 4, files):
            took = [files[f] for f, _ in work]
            self.assertLessEqual(sum(took) + max(took), 120)

    def test_measured_times_decide(self) -> None:
        self.assertEqual(cp.split(ALL, 3, TIMES)[0], [("a.spec.ts", "")])  # 90 s, so nothing else goes with it

    def test_a_pattern_finds_its_own_file_only(self) -> None:
        paths = [f"/x/web/tests/e2e/{f}" for f in [*COUNTS, "aa.spec.ts", "a-spec.ts", "a.spec.tsx"]]
        found = {p for files, _ in cp.plan(ALL, 3, TIMES) for want in files for p in paths if re.search(want, p)}
        self.assertEqual(sorted(found), sorted(paths[:len(COUNTS)]))

    def test_every_screen_is_named_once(self) -> None:
        named = [s for _, screens in cp.plan(ALL, 3, TIMES) for s in screens]
        self.assertEqual(sorted(named), sorted(f"/{n}" for n in range(COUNTS[cp.PICTURES])))

    def test_a_part_with_nothing_to_do_is_refused(self) -> None:
        with self.assertRaises(SystemExit):  # with no files playwright would run them all
            cp.plan(ALL, len(ALL) + 1, TIMES)


class Check(unittest.TestCase):
    def setUp(self) -> None:
        self.parts = {name: cp.tests(r) for name, r in part_reports(3).items()}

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
            for name, done in part_reports(3).items():
                (Path(tmp) / f"{name}.json").write_text(json.dumps(done))
            self.assertEqual(cp.check("success", ALL, Path(tmp)), 0)
            self.assertEqual(cp.check("cancelled", ALL, Path(tmp)), 1)
            (Path(tmp) / "phone-2.json").unlink()
            self.assertEqual(cp.check("success", ALL, Path(tmp)), 1)


class Workflow(unittest.TestCase):
    def setUp(self) -> None:
        self.file = load_yaml(ROOT / ".github/workflows/web-ci.yml")
        self.jobs = self.file["jobs"]

    def test_the_names_github_and_the_gate_ask_for(self) -> None:
        for size in SIZES:
            self.assertEqual([n for n, j in self.jobs.items() if j["name"] == JOBS[size]], [f"e2e-{size}"])
        self.assertEqual([n for n, j in self.jobs.items() if j["name"] == "lint, typecheck, build"], ["checks"])

    def test_the_fast_checks_count_only_if_all_passed(self) -> None:
        job = self.jobs["checks"]
        self.assertEqual((job["needs"], job["if"]), (list(FAST), "always()"))
        results = " ".join(f"${{{{ needs.{n}.result }}}}" for n in FAST)
        self.assertEqual(job["steps"], [{"name": "All of them passed", "env": {"RESULTS": results},
                                         "run": f'test "$RESULTS" = "{GREEN}"'}])
        said = " ".join(str(s.get("run")) for n in FAST for s in self.jobs[n]["steps"])
        for command in ("types_side_by_side.mjs", "npm run test:unit", "npm run build"):
            self.assertIn(command, said)

    def test_the_build_leaves_types_to_the_types_job_on_github_only(self) -> None:
        runs = [s.get("run") for s in self.jobs["types"]["steps"]][-2:]
        self.assertEqual(runs, ["npx next typegen", "node ../scripts/playbook/types_side_by_side.mjs"])
        built = [s for s in self.jobs["app"]["steps"] if s.get("run") == "npm run build"]
        self.assertEqual([s["env"]["TYPES_CHECKED_BESIDE"] for s in built], ["1"])
        config = (ROOT / "web/next.config.ts").read_text()
        self.assertEqual(config.count("ignoreBuildErrors"), 1)
        self.assertIn("ignoreBuildErrors: typesCheckedBeside }", config)
        for only in ('process.env.GITHUB_ACTIONS === "true"', "!process.env.VERCEL;"):
            self.assertIn(only, config)

    def test_the_type_check_reads_every_file_and_a_fault_in_any_turns_it_red(self) -> None:
        self.assertEqual(json.loads((ROOT / "web/package.json").read_text())["scripts"]["typecheck"], "tsc --noEmit")
        script = Path(__file__).with_name("types_side_by_side.mjs")
        for bad in (*range(FAKE_FILES), "whole app", None):
            with self.subTest(bad), tempfile.TemporaryDirectory() as tmp:
                fake = Path(tmp) / "node_modules/typescript"
                fake.mkdir(parents=True)
                (fake / "index.js").write_text(FAKE_TYPESCRIPT % (json.dumps(bad), FAKE_FILES))
                done = subprocess.run(["node", script, "3"], cwd=tmp, capture_output=True, text=True, timeout=20)
                self.assertEqual(done.returncode, 0 if bad is None else 1, done.stderr)
                checked = [line.split()[1] for line in done.stdout.splitlines() if line.startswith("checked ")]
                self.assertEqual(sorted(checked), [str(n) for n in range(FAKE_FILES)])

    def test_only_a_job_nobody_waits_for_saves_the_build_cache(self) -> None:
        saves = [n for n, j in self.jobs.items() for s in j.get("steps", [])
                 if ".next/cache" in str(s.get("with")) and "cache/restore@" not in s["uses"]]
        self.assertEqual(saves, ["next-cache"])
        self.assertFalse([n for n, j in self.jobs.items() if "next-cache" in j.get("needs", [])])

    def test_nobody_waits_for_a_job_that_only_saves(self) -> None:
        self.assertFalse([n for n, j in self.jobs.items() if set(SAVERS) & set(j.get("needs", []))])

    def test_every_piece_run_beside_the_steps_is_waited_for(self) -> None:
        for name, job in self.jobs.items():
            said = [s.get("run", "") for s in job.get("steps", [])]
            begun, waited = ([(m[1], i) for i, run in enumerate(said)
                              for m in re.finditer(rf"side\.sh {word} (\w+)", run)] for word in ("start", "wait"))
            self.assertEqual(sorted(n for n, _ in begun), sorted(n for n, _ in waited), name)
            tests = [i for i, run in enumerate(said) if "npx playwright test" in run] or [len(said)]
            for piece, at in waited:
                self.assertLess(dict(begun)[piece], at)
                self.assertLess(at, tests[0])

    def test_a_piece_that_fails_turns_the_waiting_step_red(self) -> None:
        for want in (0, 3):
            name = f"test-{os.getpid()}-{want}"
            subprocess.run([SIDE, "start", name, "sh", "-c", f"echo said; exit {want}"], check=True)
            done = subprocess.run([SIDE, "wait", name], capture_output=True, text=True, timeout=20)
            self.assertEqual((done.returncode, done.stdout.split()[0]), (want, "said"))
            for made in Path(tempfile.gettempdir()).glob(f"side-{name}.*"):
                made.unlink()

    def test_the_packed_app_has_every_package_the_app_and_the_tests_use(self) -> None:
        pack = next(s["run"] for s in self.jobs["app"]["steps"] if "packages.tar.zst" in s.get("run", ""))
        left_out = re.search(r"--exclude=node_modules/\{(.+?)\}", pack)[1].split(",")
        package = json.loads((ROOT / "web/package.json").read_text())
        used = {*package["dependencies"], "@axe-core/playwright", "@playwright/test", "playwright", "pg"}
        self.assertFalse([n for n in used if n in left_out or n.split("/")[0] in left_out])

    def test_both_sizes_have_measured_times(self) -> None:
        self.assertEqual(sorted(load_yaml(cp.TIMES)), sorted(SIZES))

    def test_every_part_starts_with_the_database_jobs_data(self) -> None:
        runs = {n: " ".join(s.get("run", "") for s in self.jobs[n]["steps"]) for n in ("database", "clicks-phone")}
        self.assertIn("click_database.py start ", runs["database"])
        self.assertIn("click_database.py save-data /tmp/db/data.tar.zst", runs["database"])
        self.assertIn("click_database.py start /tmp/db/data.tar.zst", runs["clicks-phone"])
        self.assertIn("diff /tmp/db/settings.env /tmp/sb.env", runs["clicks-phone"])

    def test_the_shares_of_lint_leave_nothing_out(self) -> None:
        said = [[s["run"] for s in self.jobs[n]["steps"] if "eslint" in s.get("run", "")]
                for n in ("lint-src", "lint-app", "lint-rest")]
        self.assertEqual(said, [["npx eslint src --concurrency=4"], ["npx eslint app --concurrency=4"],
                                ["npx eslint . --ignore-pattern 'src/**' --ignore-pattern 'app/**' --concurrency=4"]])
        self.assertEqual(json.loads((ROOT / "web/package.json").read_text())["scripts"]["lint"], "eslint .")

    def test_the_database_ports_are_kept_free_before_anything_is_fetched(self) -> None:
        text = Path(__file__).with_name("click_database.py").read_text()
        low, high = map(int, re.search(r'^PORTS = "(\d+)-(\d+)"$', text, re.M).groups())
        config = (ROOT / "web/supabase/config.toml").read_text()
        ports = [int(n) for n in re.findall(r"^\w*port = (\d+)", config, re.M)]
        self.assertTrue(ports)
        self.assertFalse([n for n in ports if not low <= n <= high])
        begin = text.split("def start(")[1]
        self.assertLess(begin.index("ip_local_reserved_ports={PORTS}"), begin.index("subprocess."))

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
                'click_parts.py check --result "$RESULT" "/tmp/plan/$SIZE/all.json" /tmp/clicks'))
            for after in (name, leave):  # they run only when the check above passed, and only name what passed
                self.assertTrue(after["if"].startswith("env.EARLIER == ''"))

    def test_both_sizes_run_the_same_parts(self) -> None:
        phone, laptop = (self.jobs[f"clicks-{size}"] for size in SIZES)
        self.assertEqual(phone["steps"], laptop["steps"])
        for size, job in zip(SIZES, (phone, laptop), strict=True):
            parts = job["strategy"]["matrix"]["part"]
            self.assertEqual(parts, list(range(1, int(self.file["env"][f"{size.upper()}_PARTS"]) + 1)))
            self.assertEqual(set(job["strategy"]["matrix"]), {"part"})
            self.assertIs(job["strategy"]["fail-fast"], False)
            self.assertEqual(job["needs"], [*FAST, "passed"])  # a red fast check stops every part before it starts
            self.assertEqual(job["env"]["SIZE"], size)
            self.assertEqual(job["if"], f"needs.passed.outputs.{size} == ''")

    def test_a_run_on_main_is_never_cancelled(self) -> None:
        self.assertEqual(self.file["concurrency"]["cancel-in-progress"], "${{ github.ref != 'refs/heads/main' }}")

    def test_every_row_security_file_runs_in_exactly_one_part(self) -> None:
        job = self.jobs["rls-parts"]
        parts = job["strategy"]["matrix"]["part"]
        self.assertEqual(parts, list(range(1, len(parts) + 1)))
        self.assertIs(job["strategy"]["fail-fast"], False)
        self.assertEqual(job["steps"][-1]["run"],
                         f"python3 ../scripts/playbook/rls_parts.py ${{{{ matrix.part }}}} {len(parts)}")
        self.assertEqual(job["steps"][-1]["env"]["APPLY_MIGRATIONS"], "1")
        names = [p.name for p in (ROOT / "web" / rls_parts.FOLDER).glob(rls_parts.FILES)]
        dealt = [rls_parts.share(names, part, len(parts)) for part in parts]
        self.assertTrue(all(dealt))
        self.assertEqual(sorted(n for d in dealt for n in d), sorted(names))
        whole = json.loads((ROOT / "web/package.json").read_text())["scripts"]["test:db"]  # all on one machine
        self.assertIn(f"node {rls_parts.FIRST} && for f in {rls_parts.FOLDER}/{rls_parts.FILES};", whole)

    def test_a_red_row_security_file_turns_its_part_red(self) -> None:
        part = Path(__file__).with_name("rls_parts.py")
        for red, want in (("", 0), (rls_parts.ALONE, 1), ("none", 1)):
            with self.subTest(red), tempfile.TemporaryDirectory() as tmp:
                (Path(tmp) / rls_parts.FOLDER).mkdir(parents=True)
                (Path(tmp) / "scripts").mkdir()
                (Path(tmp) / rls_parts.FIRST).write_text("")
                if red != "none":
                    (Path(tmp) / rls_parts.FOLDER / rls_parts.ALONE).write_text("process.exit(3)" if red else "")
                done = subprocess.run([sys.executable, part, "1", "4"], cwd=tmp, capture_output=True, timeout=20)
                self.assertEqual(done.returncode, want)

    def test_the_required_row_security_check_counts_only_if_all_passed(self) -> None:
        job = self.jobs["rls"]
        self.assertEqual(job["name"], "row security tests (signed-in user)")
        self.assertEqual((job["needs"], job["if"]), (["rls-parts", "rls-rest"], "always()"))
        self.assertEqual(job["steps"], [{
            "name": "All of them passed", "run": 'test "$RESULTS" = "success success"',
            "env": {"RESULTS": "${{ needs.rls-parts.result }} ${{ needs.rls-rest.result }}"}}])
        said = " ".join(s.get("run", "") for s in self.jobs["rls-rest"]["steps"])
        for command in ("npm run test:contract", "npm run test:mock", "db_apply_scan_test.py", "db_guard_seal_test.py",
                        "db_apply_test.py", "db_guard_test.py"):
            self.assertIn(command, said)

    def test_no_job_can_run_long(self) -> None:
        for name, job in self.jobs.items():
            most = 4 if name.startswith("clicks-") or name in ("rls-parts", "rls-rest", *SAVERS) else 2
            self.assertLessEqual(job["timeout-minutes"], most, name)

    def test_nothing_in_the_file_lets_a_red_step_pass(self) -> None:
        self.assertNotIn("continue-on-error", str(self.jobs))
        runs = [s["run"] for s in self.jobs["clicks-phone"]["steps"] if "npx playwright test" in s.get("run", "")]
        self.assertEqual(len(runs), 1)
        self.assertNotIn("||", runs[0])


if __name__ == "__main__":
    unittest.main(argv=sys.argv[:1])
