"""Sets up a made-up app from nothing and works in it: can it start, does its gate refuse and accept rightly, and can it
be brought up to date without losing its own answers? Only run here, where the shared list lives."""

import os
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import yaml

import saas_new_app as na
from common import ROOT, load_yaml
from saas_groups import FOLDER, KIT, LIST, SETUP, STEPS, asked, load, sorting_problems
from saas_test_base import INSPECTOR, ME, MSG, OTHER, look

ON = ("PAY", "AI")
FORM = {"project": "Lawn Board", "repo": "sample-co/lawn-board", "site": "lawnboard.example", "app_folders": ["web/"],
        "pictures": False}
LOOKS, RECORD = ".blueprint/proof/work/later-looks.txt", ".blueprint/proof/work/later.yaml"
JOB = "https://github.com/sample-co/lawn-board/actions/runs/7/job/7"
JUDGE = """
import os, sys
import saas_proof
def github(path):
    if "/pulls?" in path: return [{"number": 1, "base": {"ref": "main"}}]
    if "/issues/" in path: return []
    if "/runs/" in path: return {"event": "pull_request", "head_branch": "later", "path": ".github/workflows/gate.yml"}
    return {"run_id": 7, "name": "gitleaks", "conclusion": "success", "head_sha": os.environ["CODE"]}
saas_proof.fetch = github
import saas_checks
sys.argv = ["saas_checks.py", "--base", "main", "--branch", "later"]
sys.exit(saas_checks.main())
"""


class NewApp(unittest.TestCase):
    def setUp(self) -> None:
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.app = Path(tmp.name) / "app"
        self.app.mkdir()
        kit = load(ROOT / FOLDER)[0]
        self.setup = {**FORM, "answers": {**dict.fromkeys(kit["groups"], False), **dict.fromkeys(ON, True)}}
        self.said = na.install(self.app, self.setup)
        for name in ("rules", "portable_gate.sh"):  # the other half of the pack, which clone_starter.py brings
            (self.app / "scripts" / name).write_text("exit 0\n")
        self.git("init", "-qb", "main")
        self.commit("web/app/page.txt", "Mow on Friday")

    def git(self, *args: str) -> str:
        cmd = ["git", "-c", "user.name=t", "-c", "user.email=t@example.com", *args]
        return subprocess.run(cmd, cwd=self.app, capture_output=True, text=True, check=True).stdout.strip()

    def commit(self, name: str, text: str) -> str:
        (self.app / name).parent.mkdir(parents=True, exist_ok=True)
        (self.app / name).write_text(text)
        self.git("add", "-A")
        self.git("commit", "-qm", "x")
        return self.git("rev-parse", "HEAD")

    def run_here(self, *args: str, **env: str) -> subprocess.CompletedProcess:
        path = {"PATH": "/usr/bin:/bin:/usr/local/bin", "PYTHONPATH": str(self.app / FOLDER),
                "HOME": str(self.app.parent)}
        return subprocess.run([sys.executable, *args], cwd=self.app, capture_output=True, text=True, env=path | env)

    def checks(self) -> list[dict]:
        return asked(load_yaml(self.app / FOLDER / LIST), *load(self.app / FOLDER))["checks"]

    def judge(self, code: str, **changed: dict) -> subprocess.CompletedProcess:
        """Answer every check as an honest builder would, then let the app's own judge read it."""
        due = [c for c in self.checks() if c["enforced"] != "after"]
        answers = {c["id"]: {"status": "tested", "proof": "this job" if c["by"] == "gate" else JOB} if c.get("by")
                   else {"status": "looked", "why": f"opened it for {c['id']} and it holds", "proof": LOOKS}
                   for c in due}
        said = {"kind": "inspector_verdict", "by": INSPECTOR, "verdict": f"VERIFIED for commit {code}"}
        yes = {"kind": "approval", "ref": MSG, "commit": code}
        record = {"saas_checks": {**answers, **changed}, "saas_people": {"built_by": ME, "reviewed_by": OTHER},
                  "saas_commit": code, "steps": {"A": {"status": "done", "evidence": [said, yes]}}}
        self.commit(LOOKS, "\n".join(look(c, "web/app/page.txt") for c in due))
        self.commit(RECORD, yaml.safe_dump({k: v for k, v in record.items() if v}))
        return self.run_here("-c", JUDGE, CODE=code, GITHUB_JOB="gate")

    def test_it_has_its_own_list_and_nothing_of_ours(self) -> None:
        registry, (kit, ours) = load_yaml(ROOT / FOLDER / LIST), load(ROOT / FOLDER)
        theirs, (their_kit, their_setup) = load_yaml(self.app / FOLDER / LIST), load(self.app / FOLDER)
        self.assertEqual(sorting_problems(theirs, their_kit, their_setup), [])
        self.assertEqual({c["id"] for c in registry["checks"]} - {c["id"] for c in theirs["checks"]}, set(kit["own"]))
        self.assertEqual({c.get("state") for c in theirs["checks"] if c["dept"] != STEPS}, {"unfinished"})
        grouped = {i for g in kit["groups"].values() for i in g["checks"]}
        want = {c["id"] for c in theirs["checks"]} - grouped | {i for g in ON for i in kit["groups"][g]["checks"]}
        self.assertEqual({c["id"] for c in self.checks()}, want)
        self.assertIn(f"{len([i for i in want if i.startswith('SAAS')])} checks to answer", self.said)
        words = re.compile("|".join(old for old, _ in na.rewords(ours, self.setup)), re.I)
        for file in (f for f in self.git("ls-files").split("\n") if f != LOOKS):
            self.assertIsNone(words.search((self.app / file).read_text()), file)

    def test_its_own_tests_pass(self) -> None:
        for test in ("saas_groups_test.py", "saas_claims_test.py"):
            run = self.run_here(f"{FOLDER}/{test}")
            self.assertEqual(run.returncode, 0, run.stderr[-3000:])

    def test_its_gate_file_runs_only_what_it_has(self) -> None:
        steps = [s for j in load_yaml(self.app / na.GATE)["jobs"].values() for s in j["steps"]]
        used = set(re.findall(r"scripts/[\w./]+\.(?:py|sh)", " ".join(s.get("run", "") for s in steps)))
        self.assertTrue(used)
        self.assertEqual([f for f in used if not (self.app / f).exists()], [])

    def test_its_first_change(self) -> None:
        self.git("checkout", "-qb", "later")
        code = self.commit("web/app/page.txt", "Mow on Monday")
        empty = self.run_here("-c", JUDGE, CODE=code, GITHUB_JOB="gate")
        self.assertEqual(empty.returncode, 1)
        self.assertIn("expected one new record", empty.stdout)
        done = self.judge(code)
        self.assertEqual((done.returncode, done.stderr), (0, ""), done.stdout[-3000:])
        self.assertIn("PICTURES ARE OFF", done.stdout)
        self.assertIn("PARTLY THERE, whatever this record says: SAAS-223", done.stdout)

    def test_a_new_check_can_not_be_passed_over(self) -> None:
        self.git("checkout", "-qb", "later")
        code = self.commit("web/app/page.txt", "Mow on Monday")
        done = self.judge(code, **{"SAAS-217": {}, "SAAS-230": {"status": "fail", "why": "no list of models yet"}})
        self.assertEqual(done.returncode, 1)
        self.assertIn("SAAS-217 Written security rules, reviewed once a year: not answered", done.stdout)
        self.assertIn("FAIL no list of models yet", done.stdout)

    def test_switching_a_group_off_needs_a_signature(self) -> None:
        self.git("checkout", "-qb", "later")
        text = (self.app / FOLDER / SETUP).read_text()
        code = self.commit(f"{FOLDER}/{SETUP}", text.replace("  AI: yes", "  AI: no"))
        done = self.judge(code)
        self.assertEqual(done.returncode, 1)
        self.assertIn("SAAS-230: is no longer asked (AI); the inspector's verdict must sign", done.stdout)

    def test_a_bad_sorting_turns_its_gate_red(self) -> None:
        self.git("checkout", "-qb", "later")
        text = (self.app / FOLDER / SETUP).read_text()
        code = self.commit(f"{FOLDER}/{SETUP}", text.replace("  AI: yes", "  AI: later"))
        done = self.judge(code)
        self.assertEqual(done.returncode, 1)
        self.assertIn("(AI) needs yes, no or undecided", done.stdout)

    def test_its_gate_really_runs_the_judge(self) -> None:
        """The step itself, run as GitHub would, on a change with no record."""
        self.git("remote", "add", "origin", str(self.app))
        self.git("checkout", "-qb", "later")
        self.commit("web/app/page.txt", "Mow on Monday")
        step = next(s for s in load_yaml(self.app / na.GATE)["jobs"]["gate"]["steps"] if s.get("id") == "answers")
        env = {**os.environ, "RUNNER_TEMP": str(self.app.parent), "BASE": "main", "HEAD": "later"}
        env.pop("PLAYBOOK_ROOT", None)
        run = subprocess.run(["bash", "-e", "-c", step["run"]], cwd=self.app, capture_output=True, text=True, env=env)
        self.assertEqual(run.returncode, 1, run.stderr)
        self.assertIn("expected one new record", run.stdout)

    def test_pictures_are_yes_only_for_pages_it_can_follow(self) -> None:
        text = (self.app / FOLDER / SETUP).read_text()
        self.commit(f"{FOLDER}/{SETUP}", text.replace("pictures: no", "pictures: yes"))
        self.git("rm", "-q", "web/app/page.txt")
        ask = "import saas_groups as g; print('\\n'.join(g.branch_problems('main')[0]))"
        self.assertIn("there are no screens in web/app/", self.run_here("-c", ask).stdout)
        self.commit("web/app/page.css", "a {}")
        self.assertIn("there are no screens in web/app/", self.run_here("-c", ask).stdout)
        self.commit("web/app/page.tsx", "export default function Page() {}")
        self.assertEqual(self.run_here("-c", ask).stdout.strip(), "")
        for page in ("web/app/a/page.jsx", "web/app/b/page.mdx", "web/app/c/page.vue", "web/app/test/page.tsx",
                     "web/src/app/d/page.tsx", "web/pages/e.tsx", "web/src/routes/f.svelte", "web/public/g.html"):
            self.commit(page, "x")
            self.assertIn(f"{page}: pictures is yes", self.run_here("-c", ask).stdout)
            self.git("rm", "-q", page)

    def test_a_false_claim_turns_its_gate_red(self) -> None:
        self.assertEqual(self.run_here(f"{FOLDER}/saas_claims.py").returncode, 0)
        self.commit("web/app/page.txt", "Lawn Board is SOC 2 certified")
        self.assertEqual(self.run_here(f"{FOLDER}/saas_claims.py").returncode, 1)

    def test_bringing_it_up_to_date_keeps_what_is_its_own(self) -> None:
        def same() -> list[str]:
            return na.differences(self.app, na.plan(self.app, load_yaml(self.app / FOLDER / SETUP)))

        self.assertEqual(same(), [])
        path = self.app / FOLDER / LIST
        own = '  - { id: LAWN-001, dept: DEPT-01, state: unfinished, enforced: read, name: "Mower noise" }\n'
        text = path.read_text()
        line = next(row for row in text.split("\n") if "id: SAAS-009," in row)
        text = text.replace(line, line.replace("enforced: read", 'enforced: part, by: "gate: speed"')) + own
        path.write_text(text)
        kit = self.app / FOLDER / KIT
        kit.write_text(kit.read_text().replace("means:\n", "means:\n  LAWN-001: Quiet\n"))
        self.assertEqual(same(), [])
        old = text.replace(next(row for row in text.split("\n") if "id: SAAS-242," in row) + "\n", "")
        path.write_text(old)
        judge = self.app / FOLDER / "saas_checks.py"
        judge.write_text("print('edited here')\n")
        self.assertEqual(set(same()), {f"{FOLDER}/{LIST}", f"{FOLDER}/saas_checks.py"})
        na.write(self.app, na.plan(self.app, load_yaml(self.app / FOLDER / SETUP)))
        now = {c["id"]: c for c in load_yaml(path)["checks"]}
        self.assertEqual(now["SAAS-009"]["by"], "gate: speed")
        self.assertTrue({"SAAS-242", "LAWN-001"} <= set(now))
        self.assertEqual(same(), [])


class BothGates(unittest.TestCase):
    """The commands that must be in our own gate file and in the one a new app gets, and may not fail quietly."""

    def test_the_judge_the_claims_and_their_tests_are_run(self) -> None:
        for path in (na.GATE, load(ROOT / FOLDER)[0]["gate"]):
            job = load_yaml(ROOT / path)["jobs"]["gate"]
            steps = {line.strip(): s for s in job["steps"] for line in s.get("run", "").split("\n")}
            judge = 'PLAYBOOK_ROOT="$PWD" python3 "$judge" --base "origin/$BASE" --branch "$HEAD"'
            for wanted in (judge, "python3 scripts/playbook/saas_claims.py"):
                self.assertIn(wanted, steps, path)
                self.assertIn(steps[wanted].get("if"), (None, "${{ success() || steps.answers.outcome == 'failure' }}"))
                self.assertNotIn("continue-on-error", {**job, **steps[wanted]}, path)
            runs = " ".join(steps)
            for test in ("saas_groups_test.py", "saas_claims_test.py"):
                self.assertIn(f"python3 scripts/playbook/{test}", runs, path)


class Form(unittest.TestCase):
    def test_an_empty_or_wrong_form_is_refused(self) -> None:
        registry, (kit, _) = load_yaml(ROOT / FOLDER / LIST), load(ROOT / FOLDER)
        empty = na.setup_problems(yaml.safe_load(na.form(kit)), registry, kit)
        self.assertEqual(len(empty), 3 + len(kit["groups"]))
        good = {**FORM, "answers": dict.fromkeys(kit["groups"], "undecided")}
        self.assertEqual(na.setup_problems(good, registry, kit), [])
        for bad in ({"repo": "nope"}, {"site": "https://x.example"}, {"app_folders": []}, {"app_folders": ["web"]},
                    {"pictures": True, "app_folders": ["app/"]}):
            self.assertEqual(len(na.setup_problems({**good, **bad}, registry, kit)), 1, bad)

    def test_the_kit_names_only_files_that_exist(self) -> None:
        kit = load(ROOT / FOLDER)[0]
        self.assertEqual([p for p in [*kit["files"], kit["gate"]] if not (ROOT / p).is_file()], [])


if __name__ == "__main__":
    unittest.main(argv=sys.argv[:1])
