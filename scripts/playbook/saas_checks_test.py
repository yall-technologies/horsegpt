#!/usr/bin/env python3
"""Attacks on saas_checks.py: each test tries to get past it the way a hurried AI would, and must be refused."""

import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import proof_check
import saas_checks as sc
import saas_proof
from common import load_yaml

REG = load_yaml(sc.REGISTRY)
SITE = "https://github.com/yall-technologies/horsegpt"
BEFORE = [c for c in REG["checks"] if c["enforced"] != sc.AFTER]
NAMES = sorted({n for v in REG["proof_jobs"].values() for n in v["jobs"]})
JOB_IDS = {name: str(i) for i, name in enumerate(NAMES, 100)}
FILES = {JOB_IDS[n]: f".github/workflows/{f}" for v in REG["proof_jobs"].values() for n, f in v["jobs"].items()}
ME, OTHER = "session_" + "a" * 24, "session_" + "b" * 24
SHOWN = ".blueprint/proof/mini-app/seen.yaml"


def job(name: str) -> str:
    return f"{SITE}/actions/runs/{JOB_IDS[name]}/job/{JOB_IDS[name]}"


class Attacks(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        for mod in (proof_check, saas_proof, sc):
            patch = mock.patch.object(mod, "ROOT", self.root)
            patch.start()
            self.addCleanup(patch.stop)
        self.addCleanup(self.tmp.cleanup)
        self.git("init", "-qb", "main")
        self.commit("a.txt", "1")
        self.git("checkout", "-qb", "work")
        self.sha = self.commit("a.txt", "2")
        self.made_on, self.job = self.sha, {"conclusion": "success"}
        self.commit(SHOWN, "\n".join(f"{c['id']}: opened the page for {c['name']} and it holds" for c in BEFORE))

    def git(self, *args: str) -> str:
        cmd = ["git", "-c", "user.name=t", "-c", "user.email=t@example.com", *args]
        return subprocess.run(cmd, cwd=self.root, capture_output=True, text=True, check=True).stdout.strip()

    def commit(self, name: str, text: str) -> str:
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text)
        self.git("add", "-A")
        self.git("commit", "-qm", "x")
        return self.git("rev-parse", "HEAD")

    def get(self, url: str) -> dict:
        name, num = next((n, i) for n, i in JOB_IDS.items() if url.endswith(f"/{i}"))
        if "/runs/" in url:
            return {"path": self.job.get("path") or FILES[num]}
        return {"run_id": num, "name": name, "head_sha": self.sha, **self.job}

    def answers(self) -> dict:
        out = {}
        for c in BEFORE:
            if c["enforced"] in sc.BY_JOB:
                out[c["id"]] = {"status": "tested", "proof": [job(n) for n in sc.kind_of(c, REG)["jobs"]]}
            else:
                seen = f"opened it for {c['id']} and it holds"
                out[c["id"]] = {"status": "looked", "why": seen, "proof": SHOWN}
        return out

    def record(self, answers: dict, built: str = ME, reviewed: str = OTHER) -> dict:
        people = {"built_by": built, "reviewed_by": reviewed}
        return {"saas_checks": answers, "saas_people": people, "saas_commit": self.made_on}

    def found(self, answers: dict) -> list[str]:
        return sc.problems(REG, self.record(answers), "main", self.get)

    def test_honest_and_complete_passes(self) -> None:
        self.assertEqual(self.found(self.answers()), [])

    def test_nothing_answered(self) -> None:
        self.assertEqual(len(self.found({})), len(BEFORE))

    def test_one_check_left_out(self) -> None:
        a = self.answers()
        del a["SAAS-132"]
        self.assertEqual(len(self.found(a)), 1)

    def test_typed_words_instead_of_proof(self) -> None:
        a = {i: {"status": "tested", "proof": "trust me, never ran it"} for i in self.answers()}
        self.assertEqual(len(self.found(a)), len(BEFORE))

    def test_link_to_a_failed_job(self) -> None:
        self.job = {"conclusion": "failure"}
        self.assertIn("did not pass", self.found(self.answers())[0])

    def test_green_job_that_covers_something_else(self) -> None:
        a = self.answers()
        a["SAAS-132"]["proof"] = job("gitleaks")
        self.assertIn("doesn't cover this check", self.found(a)[0])

    def test_green_job_from_old_work(self) -> None:
        self.sha = self.git("rev-parse", "main")
        self.assertIn("not from this branch", self.found(self.answers())[0])

    def test_code_changed_after_the_proof(self) -> None:
        self.commit("a.txt", "3")
        self.assertIn("code changed", self.found(self.answers())[0])

    def test_looks_go_stale_when_code_changes(self) -> None:
        self.sha = self.commit("a.txt", "3")
        self.assertEqual([p[:11] for p in self.found(self.answers())], ["saas_commit"])

    def test_adding_only_the_record_after_the_proof_is_fine(self) -> None:
        self.commit(".blueprint/proof/mini-app/work.yaml", "x: 1")
        self.assertEqual(self.found(self.answers()), [])

    def test_only_this_branch_may_add_its_own_looks_file(self) -> None:
        self.commit(".blueprint/proof/mini-app/work-looks.txt", "SAAS-001: seen")
        self.commit(".blueprint/proof/mini-app/other-looks.txt", "SAAS-001: seen")
        bad = [p.split(":")[0] for p in proof_check.proof_file_problems("main", "work")]
        self.assertEqual(bad, [".blueprint/proof/mini-app/other-looks.txt", SHOWN])

    def test_looking_where_a_job_decides(self) -> None:
        a = self.answers()
        a["SAAS-132"] = {"status": "looked", "why": "read the code and it seems right", "proof": "a.txt"}
        self.assertIn("looking is not enough", self.found(a)[0])

    def test_looking_with_nothing_to_show(self) -> None:
        for proof in ("", "I checked", "no/such/file.png", "http://x", "https://github.com/not/a-page", "a.txt"):
            a = self.answers()
            a["SAAS-014"]["proof"] = proof
            self.assertIn("needs a proof file", self.found(a)[0])

    def test_builder_reviews_own_work_or_names_nobody(self) -> None:
        for built, reviewed in ((ME, ME), (ME, ""), ("", OTHER), ("a", "b"), ("session-a", "session a")):
            found = sc.problems(REG, self.record(self.answers(), built, reviewed), "main", self.get)
            self.assertEqual(len(found), 1)

    def test_calling_a_look_a_test(self) -> None:
        a = self.answers()
        a["SAAS-014"] = {"status": "tested", "proof": job("gate")}
        self.assertIn("use looked", self.found(a)[0])

    def test_this_job_only_counts_inside_the_gate_job(self) -> None:
        a = self.answers()
        a["SAAS-001"]["proof"] = "this job"
        with mock.patch.dict("os.environ", {"GITHUB_JOB": "elsewhere"}):
            self.assertEqual(len(self.found(a)), 1)
        with mock.patch.dict("os.environ", {"GITHUB_JOB": "gate"}):
            self.assertEqual(self.found(a), [])
            a["SAAS-132"]["proof"] = "this job"
            self.assertEqual(len(self.found(a)), 1)

    def untouched(self) -> dict:
        return {i: {"status": "untouched", "why": "this change does not touch it at all"} for i in self.answers()}

    def test_untouched_everywhere_on_a_new_screen(self) -> None:
        self.made_on = self.commit("web/app/page.tsx", "x")
        found = self.found(self.untouched())
        self.assertTrue(any("untouched is wrong: web/app/page.tsx" in p for p in found))

    def test_untouched_where_the_gate_covers_every_file(self) -> None:
        covered = [c for c in BEFORE if c["enforced"] in sc.BY_JOB and "" in sc.kind_of(c, REG)["covers"]]
        steps = [c for c in BEFORE if c["dept"] == sc.STEPS and c not in covered and not c.get("covers")]
        self.assertEqual(len(self.found(self.untouched())), len(covered) + len(steps))

    def test_untouched_look_checks_on_a_new_screen(self) -> None:
        self.made_on = self.commit("web/app/page.tsx", "x")
        found = " ".join(self.found(self.untouched()))
        for cid in ("SAAS-014", "SAAS-080", "SAAS-207", "STEP-12", "STEP-13", "STEP-15"):
            self.assertIn(cid, found)

    def test_sample_data_for_click_tests_may_change_with_a_screen(self) -> None:
        self.assertIsNone(sc.rule_problem({"web/scripts/mock-services.mjs", "web/app/a.tsx"}, REG, set()))

    def test_removing_a_test_along_with_other_work(self) -> None:
        gone, work = "web/tests/unit/a.test.mjs", "web/app/a.tsx"
        self.assertIn("own pull request", sc.rule_problem({gone, work}, REG, {gone}))
        self.assertIsNone(sc.rule_problem({gone, work}, REG, set()))

    def test_answers_used_as_their_own_proof(self) -> None:
        path = ".blueprint/proof/mini-app/work.yaml"
        self.commit(path, "saas_checks:\n  SAAS-014: {status: looked, why: opened the page and it was quick}")
        a = self.answers()
        a["SAAS-014"]["proof"] = path
        self.assertIn("doesn't say what was seen", self.found(a)[0])

    def test_one_sentence_for_every_look(self) -> None:
        self.commit(SHOWN, "\n".join(f"{c['id']}: opened it and it all holds up fine" for c in BEFORE))
        self.assertIn("one look copied", self.found(self.answers())[-1])

    def test_every_path_in_the_registry_exists(self) -> None:
        here = Path(__file__).resolve().parents[2]
        files = subprocess.run(["git", "ls-files"], cwd=here, capture_output=True, text=True, check=True).stdout.split()
        folders = [*REG["rule_files"], *REG["test_folders"], *REG["look_covers"]]
        self.assertEqual([p for p in folders if not any(f.startswith(p) for f in files)], [])

    def test_empty_list_of_jobs(self) -> None:
        a = self.answers()
        a["SAAS-003"]["proof"] = []
        self.assertIn("needs a job link", self.found(a)[0])

    def test_one_look_file_that_says_nothing_about_the_check(self) -> None:
        self.commit(".blueprint/proof/mini-app/x.yaml", "SAAS-014: ok")
        a = self.answers()
        a["SAAS-014"]["proof"] = a["SAAS-035"]["proof"] = ".blueprint/proof/mini-app/x.yaml"
        self.assertEqual(len([p for p in self.found(a) if "doesn't say what was seen" in p]), 2)

    def test_editing_the_gate_or_the_checks_with_other_work(self) -> None:
        for rule, work in (("scripts/gate.sh", "web/app/a.tsx"), ("scripts/playbook/x.py", "scripts/load_x.py")):
            self.assertIn("own pull request", sc.rule_problem({rule, work}, REG, set()))

    def test_job_of_the_same_name_from_another_workflow(self) -> None:
        self.job["path"] = ".github/workflows/fake.yml"
        self.assertIn("doesn't cover this check", self.found(self.answers())[0])

    def test_only_one_of_the_jobs_a_check_needs(self) -> None:
        a = self.answers()
        a["STEP-14"]["proof"] = job("process proof")
        self.assertIn("also needs", self.found(a)[0])

    def test_editing_the_checks_along_with_the_work(self) -> None:
        self.sha = self.made_on = self.commit("scripts/playbook/saas_departments.yaml", "checks: []")
        self.assertIn("needs its own pull request", self.found(self.answers())[0])

    def test_fail_hidden_by_writing_the_check_twice(self) -> None:
        twice = "saas_checks:\n  SAAS-001: {status: fail}\n  SAAS-001: {status: untouched}\n"
        self.commit(".blueprint/proof/mini-app/work.yaml", twice)
        self.assertIn("written twice: SAAS-001", sc.own_record("work", "main")[1])

    def test_marked_fail(self) -> None:
        a = self.answers()
        a["SAAS-001"] = {"status": "fail"}
        self.assertIn("FAIL", self.found(a)[0])

    def test_calling_anything_a_pass(self) -> None:
        a = self.answers()
        a["SAAS-001"]["status"] = "pass"
        self.assertIn("not answered", self.found(a)[0])

    def test_calling_a_check_proven_without_a_link(self) -> None:
        checks = [{**REG["checks"][0], "state": "proven"}, *REG["checks"][1:]]
        for proof in ("", "https://a.b", "a.txt"):
            checks[0]["proof"] = proof
            self.assertIn("proven needs a proof file", sc.state_problems({**REG, "checks": checks}, {"a.txt"})[0])

    def test_unfinished_checks_block_unless_allowed(self) -> None:
        unfinished = [c for c in REG["checks"] if c["dept"] != sc.STEPS and c["state"] != "proven"]
        self.assertEqual(len(sc.state_problems({**REG, "allow_unfinished": False}, set())), len(unfinished))

    def test_old_record_of_a_reused_branch(self) -> None:
        self.git("checkout", "-q", "main")
        self.commit(".blueprint/proof/mini-app/work.yaml", "saas_checks: {SAAS-001: {status: tested}}")
        self.git("checkout", "-qB", "work")
        self.commit("a.txt", "9")
        self.assertIn("found 0", sc.own_record("work", "main")[1])


if __name__ == "__main__":
    unittest.main(argv=sys.argv[:1])
