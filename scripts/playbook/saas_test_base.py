"""The small test repository that saas_checks_test.py and saas_bypass_test.py attack. GitHub's replies are stood in."""

import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import proof_check
import saas_checks as sc
import saas_look
from common import load_yaml

REG = load_yaml(sc.REGISTRY)
SITE = "https://github.com/yall-technologies/horsegpt"
BEFORE = [c for c in REG["checks"] if c["enforced"] != sc.AFTER]
NAMES = sorted({n for v in REG["proof_jobs"].values() for n in v["jobs"]})
JOB_IDS = {name: str(i) for i, name in enumerate(NAMES, 100)}
FILES = {JOB_IDS[n]: f".github/workflows/{f}" for v in REG["proof_jobs"].values() for n, f in v["jobs"].items()}
ME, OTHER, INSPECTOR = ("session_" + c * 24 for c in "abd")
LETTERS = str.maketrans("0123456789", "abcdefghij")
MSG = "cmsg_" + "c" * 24
SHOWN = ".blueprint/proof/mini-app/seen.yaml"


def job(name: str) -> str:
    return f"{SITE}/actions/runs/{JOB_IDS[name]}/job/{JOB_IDS[name]}"


def look(check: dict, where: str = "a.txt") -> str:
    word = " ".join(sorted(set(check["id"].lower().replace("-", " ").translate(LETTERS).split())))
    return f"{check['id']}: holds | where: {where} | saw: opened the page and read {word} on it"


class Harness(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        for mod in (proof_check, saas_look, sc):
            patch = mock.patch.object(mod, "ROOT", self.root)
            patch.start()
            self.addCleanup(patch.stop)
        self.addCleanup(self.tmp.cleanup)
        self.git("init", "-qb", "main")
        self.commit("a.txt", "1")
        self.git("checkout", "-qb", "work")
        self.sha = self.commit("a.txt", "2")
        self.pulls, self.events = [{"number": 9, "base": {"ref": "main"}}], []
        self.made_on, self.job = self.sha, {"conclusion": "success"}
        self.commit(SHOWN, "\n".join(look(c) for c in BEFORE))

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
        if "/pulls?" in url:
            return self.pulls
        if "/issues/" in url:
            return self.events
        name, num = next((n, i) for n, i in JOB_IDS.items() if url.endswith(f"/{i}"))
        if "/runs/" in url:
            return {"event": "pull_request", "head_branch": "work", "path": self.job.get("path") or FILES[num]}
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
        return {"saas_checks": answers, "saas_people": people, "saas_commit": self.made_on, "steps": self.steps()}

    def steps(self, verdict: str = "VERIFIED", signs: tuple = (), ref: str = MSG) -> dict:
        text = f"{verdict} for commit {self.made_on}"
        said = {"kind": "inspector_verdict", "by": INSPECTOR, "signs": [*signs], "verdict": text}
        yes = {"kind": "approval", "ref": ref, "commit": self.made_on}
        return {"NP-4": {"status": "done", "evidence": [said]}, "NP-5": {"status": "done", "evidence": [yes]}}

    def found(self, answers: dict) -> list[str]:
        return sc.problems(REG, self.record(answers), "main", self.get)
