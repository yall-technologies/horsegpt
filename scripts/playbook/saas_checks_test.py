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
from common import load_yaml

REG = load_yaml(sc.REGISTRY)
SITE = "https://github.com/yall-technologies/horsegpt"
BEFORE = [c for c in REG["checks"] if c["enforced"] != sc.AFTER]
JOB_IDS = {name: str(i) for i, name in enumerate(sorted({n for v in REG["proof_jobs"].values() for n in v}), 100)}


def job(name: str) -> str:
    return f"{SITE}/actions/runs/1/job/{JOB_IDS[name]}"


class Attacks(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.root, self.kept = Path(self.tmp.name), proof_check.ROOT
        proof_check.ROOT = self.root
        self.git("init", "-qb", "main")
        self.commit("a.txt", "1")
        self.git("checkout", "-qb", "work")
        self.sha = self.commit("a.txt", "2")
        self.job = {"conclusion": "success"}

    def tearDown(self) -> None:
        proof_check.ROOT = self.kept
        self.tmp.cleanup()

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
        name = next(n for n, i in JOB_IDS.items() if url.endswith(f"/{i}"))
        return {"run_id": 1, "name": name, "head_sha": self.sha, **self.job}

    def answers(self) -> dict:
        out = {}
        for c in BEFORE:
            kind = str(c.get("by") or "").split(" ")[0].rstrip(":;,")
            if c["enforced"] in sc.BY_JOB:
                out[c["id"]] = {"status": "pass", "proof": job(REG["proof_jobs"][kind][0])}
            else:
                seen = f"opened it for {c['id']} and it holds"
                out[c["id"]] = {"status": "looked", "why": seen, "proof": "a.txt"}
        return out

    @staticmethod
    def record(answers: dict, built: str = "session-a", reviewed: str = "session-b") -> dict:
        return {"saas_checks": answers, "saas_people": {"built_by": built, "reviewed_by": reviewed}}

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
        a = {i: {"status": "pass", "proof": "trust me, never ran it"} for i in self.answers()}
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

    def test_adding_only_the_record_after_the_proof_is_fine(self) -> None:
        self.commit(".blueprint/proof/mini-app/work.yaml", "x: 1")
        self.assertEqual(self.found(self.answers()), [])

    def test_looking_where_a_job_decides(self) -> None:
        a = self.answers()
        a["SAAS-132"] = {"status": "looked", "why": "read the code and it seems right", "proof": "a.txt"}
        self.assertIn("looking is not enough", self.found(a)[0])

    def test_looking_with_nothing_to_show(self) -> None:
        for proof in ("", "I checked", "no/such/file.png", "http://x"):
            a = self.answers()
            a["SAAS-014"]["proof"] = proof
            self.assertIn("needs a file or link", self.found(a)[0])

    def test_builder_reviews_own_work_or_names_nobody(self) -> None:
        for built, reviewed in (("session-a", "Session-A"), ("session-a", ""), ("", "session-b")):
            found = sc.problems(REG, self.record(self.answers(), built, reviewed), "main", self.get)
            self.assertEqual(len(found), 1)

    def test_calling_a_look_a_pass(self) -> None:
        a = self.answers()
        a["SAAS-014"] = {"status": "pass", "proof": job("gate")}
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

    def test_one_excuse_for_everything(self) -> None:
        a = {i: {"status": "na", "why": "this change does not touch it at all"} for i in self.answers()}
        self.assertIn("one reason copied", self.found(a)[0])

    def test_marked_fail(self) -> None:
        a = self.answers()
        a["SAAS-001"] = {"status": "fail"}
        self.assertIn("FAIL", self.found(a)[0])

    def test_open_only_for_what_was_not_passing_and_only_when_allowed(self) -> None:
        a = self.answers()
        a["SAAS-055"] = {"status": "open", "why": "sales tax is not built yet"}  # not passing in the sheet
        for allowed, bad in ((True, 0), (False, 1)):
            self.assertEqual(len(sc.problems({**REG, "allow_open": allowed}, self.record(a), "main", self.get)), bad)
        a["SAAS-001"] = {"status": "open", "why": "pretending this never worked before"}  # passing in the sheet
        found = sc.problems({**REG, "allow_open": True}, self.record(a), "main", self.get)
        self.assertIn("open is not accepted", found[0])

    def test_old_record_of_a_reused_branch(self) -> None:
        self.git("checkout", "-q", "main")
        self.commit(".blueprint/proof/mini-app/work.yaml", "saas_checks: {SAAS-001: {status: pass}}")
        self.git("checkout", "-qB", "work")
        self.commit("a.txt", "9")
        self.assertIn("found 0", sc.own_record("work", "main")[1])


if __name__ == "__main__":
    unittest.main(argv=sys.argv[:1])
