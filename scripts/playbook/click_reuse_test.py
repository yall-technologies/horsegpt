#!/usr/bin/env python3
"""An earlier green run stands in only for exactly the same merged files, tools, screens and machine image, on the same
day. Everything else runs again, whatever a run says about itself.
Usage: python3 scripts/playbook/click_reuse_test.py"""

import contextlib
import io
import itertools
import os
import re
import subprocess
import tempfile
import unittest
from datetime import UTC, datetime, timedelta
from pathlib import Path
from unittest import mock

import click_parts as cp
import click_reuse as cr
from common import ROOT

NOW = datetime(2026, 12, 29, 20, tzinfo=UTC)
FILES = "\n".join(("100644 blob aa\tweb/app/page.tsx", "100644 blob bb\t.blueprint/proof/mini-app/x.yaml",
                   "100644 blob cc\tAGENTS.yaml", f"100644 blob ee\t{cr.WORKFLOW}"))
SCREENS = '["/"]'
IMAGE = "ubuntu24-1.2"


class Key(unittest.TestCase):
    def of(self, files: str = FILES, size: str = "phone", screens: str = '["/", "/barn"]', on: tuple = (IMAGE,)) -> str:
        return cr.key(size, screens, files, list(on))

    def test_proof_papers_do_not_count(self) -> None:
        self.assertEqual(self.of(), self.of(FILES.replace("blob bb", "blob b2")))
        self.assertEqual(self.of(), self.of(FILES + "\n100644 blob dd\t.blueprint/proof/new.yaml"))

    def test_everything_else_counts(self) -> None:
        for other in (FILES.replace("blob aa", "blob a2"), FILES.replace("blob cc", "blob c2"),
                      FILES.replace("blob ee", "blob e2"), FILES.replace("100644 blob aa", "100755 blob aa"),
                      FILES.replace("app/page", "app/other"), FILES + "\n100644 blob dd\tx/.blueprint/proof/a",
                      *(f"{FILES}\n100644 blob dd\t{new}" for new in (
                          "web/new.ts", ".blueprint/proofs.yaml", ".github/workflows/new.yml", "scripts/new.py",
                          "package-lock.json", "web/supabase/config.toml", ".env.example"))):
            with self.subTest(other):
                self.assertNotEqual(self.of(), self.of(other))

    def test_size_screens_and_machine_count(self) -> None:
        for other in ({"size": "laptop"}, {"screens": '["/"]'}, {"on": ("ubuntu24-1.3",)},
                      {"on": (IMAGE, "ubuntu24-1.3")}):  # parts that ran on two images match no single machine
            with self.subTest(other):
                self.assertNotEqual(self.of(), self.of(**other))
        self.assertEqual(self.of(), self.of(screens='["/barn", "/"]', on=(IMAGE, IMAGE)))

    def test_no_name_when_something_is_not_known(self) -> None:
        for bad in ({"files": ""}, {"files": FILES.replace("web-ci.yml", "x.yml")}, {"on": ()}, {"on": (IMAGE, "")},
                    {"files": FILES + "\n120000 blob dd\tweb/link"}):  # a link could lead to a proof paper
            with self.subTest(bad), self.assertRaises(ValueError):
                self.of(**bad)


class Earlier(unittest.TestCase):
    """A real git repository and a made-up GitHub. The branch: red code, then good code, then a proof paper."""

    @classmethod
    def setUpClass(cls) -> None:
        cls.tmp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(cls.tmp.cleanup)
        cls.origin, cls.here = Path(cls.tmp.name) / "origin", Path(cls.tmp.name) / "here"
        cls.origin.mkdir()
        cls.run_git(cls.origin, "init", "-q", "-b", "main")
        cls.run_git(cls.origin, "config", "uploadpack.allowAnySHA1InWant", "true")
        cls.save({cr.WORKFLOW: "jobs", "web/a.ts": "old", "web/b.ts": "b"})
        cls.run_git(cls.origin, "checkout", "-q", "-b", "work")
        cls.red = cls.save({"web/a.ts": "broken"})
        cls.code = cls.save({"web/a.ts": "new"})
        cls.paper = cls.save({".blueprint/proof/x.yaml": "proof"})
        cls.newer = cls.save({"web/a.ts": "newer"})
        cls.run_git(cls.origin, "checkout", "-q", "main")
        cls.run_git(Path(cls.tmp.name), "clone", "-q", str(cls.origin), "here")
        cls.run_git(cls.here, "checkout", "-q", "-b", "pr", "origin/main")
        cls.run_git(cls.here, "merge", "-q", "--no-ff", "-m", "merge", cls.paper)

    @staticmethod
    def run_git(where: Path, *args: str) -> str:
        me = ("-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false")
        return subprocess.run(["git", *me, *args], cwd=where, check=True, capture_output=True, text=True).stdout.strip()

    @classmethod
    def save(cls, files: dict[str, str]) -> str:
        for name, text in files.items():
            (cls.origin / name).parent.mkdir(parents=True, exist_ok=True)
            (cls.origin / name).write_text(text)
        cls.run_git(cls.origin, "add", ".")
        cls.run_git(cls.origin, "commit", "-q", "-m", "x")
        return cls.run_git(cls.origin, "rev-parse", "HEAD")

    def setUp(self) -> None:
        def git(*args: str) -> subprocess.CompletedProcess:
            return subprocess.run(["git", *args], cwd=self.here, capture_output=True, text=True)
        env = {"GITHUB_HEAD_REF": "work", "GITHUB_RUN_ID": "9", "ImageOS": "ubuntu24", "ImageVersion": "1.2",
               "GITHUB_EVENT_NAME": "pull_request", "GITHUB_RUN_ATTEMPT": "1", "GITHUB_REF": "refs/pull/3/merge"}
        clock = mock.Mock(wraps=datetime, now=lambda _zone: self.now)
        self.now, self.naps = NOW, 0
        for patch in (mock.patch.object(cr, "git", git), mock.patch.object(cr, "ask", self.ask),
                      mock.patch.object(cr, "datetime", clock), mock.patch.dict(os.environ, env),
                      mock.patch.object(cr.wait, "__defaults__", (self.nap,)),
                      mock.patch.object(cr.steadily, "__defaults__", (lambda _seconds: None,)),
                      contextlib.redirect_stderr(io.StringIO())):
            patch.__enter__()
            self.addCleanup(patch.__exit__, None, None, None)
        self.runs = {7: self.a_run(7, self.code), 9: self.a_run(9, self.paper, status="in_progress", conclusion=None)}
        self.jobs = {7: [{"name": n, "status": "completed", "conclusion": "success"} for n in cr.JOBS.values()]}
        self.left = {cr.key(size, SCREENS, cr.files("HEAD"), [IMAGE]): [7] for size in cr.JOBS}
        self.pulls, self.events = [self.a_pull(3)], {3: ["assigned", "closed", "reopened"]}
        self.later = lambda: None

    @staticmethod
    def a_pull(number: int, into: str = "main", state: str = "open") -> dict:
        opened = (NOW - timedelta(days=1)).isoformat()
        return {"number": number, "state": state, "created_at": opened, "base": {"ref": into}}

    @staticmethod
    def a_run(number: int, sha: str, **other: object) -> dict:
        return {"id": number, "run_number": number, "head_sha": sha, "path": cr.WORKFLOW, "event": "pull_request",
                "status": "completed", "conclusion": "success", "created_at": (NOW - timedelta(hours=1)).isoformat(),
                "run_started_at": NOW.isoformat(), "updated_at": NOW.isoformat(),  # a second try moves these two
                "repository": {"id": 1}, "head_branch": "work", "pull_requests": [{"number": 3}],
                "head_repository": {"id": 1}} | other

    def nap(self, _seconds: float) -> None:
        self.naps += 1
        self.later()

    def ask(self, path: str) -> dict | list:
        if path.startswith("pulls?"):
            self.assertRegex(path, "state=all.*head=yall-technologies:work$")
            return self.pulls
        if path == "pulls/3":
            return self.pulls[0]
        if page := re.match(r"issues/(\d+)/events\?per_page=100&page=(\d+)", path):
            last = int(page[2]) * 100
            return [{"event": e} for e in self.events[int(page[1])][last - 100:last]]
        if path.startswith("actions/artifacts?"):
            name = path.rpartition("name=")[2]
            return {"artifacts": [{"name": name, "expired": False, "workflow_run": {"id": n}}
                                  for n in self.left.get(name, [])]}
        if path.startswith("actions/workflows/web-ci.yml/runs?"):
            return {"workflow_runs": list(self.runs.values())}
        number = int(re.match(r"actions/runs/(\d+)", path)[1])
        return {"jobs": self.jobs.get(number, [])} if "/jobs" in path else self.runs[number]

    def answer(self) -> tuple:
        got = cr.answers(SCREENS)
        return got["phone"], got["laptop"]


class Cheating(Earlier):
    """Every case here has the right name on it. The name alone must never be enough."""

    def test_the_honest_run_is_used(self) -> None:
        self.assertEqual((self.answer(), self.naps), ((7, 7), 0))

    def test_a_run_of_other_files_that_left_our_name(self) -> None:
        for sha in (self.red, self.newer, "0" * 40):
            with self.subTest(sha):
                self.runs[7]["head_sha"] = sha
                self.assertEqual(self.answer(), (None, None))

    def test_a_run_that_was_not_all_green(self) -> None:
        for status, ended in (("completed", "failure"), ("completed", "cancelled"), ("completed", "timed_out"),
                              ("completed", "skipped"), ("completed", "neutral"), ("completed", None),
                              ("queued", None), (None, "success"), ("in_progress", "success")):
            with self.subTest(status=status, ended=ended):
                self.runs[7] |= {"status": status, "conclusion": ended}
                self.assertIsNone(cr.find(next(iter(self.left)), "phone", self.ask, lambda _sha: True, NOW))

    def test_a_copy_another_workflow_or_another_event(self) -> None:
        good = dict(self.runs[7])
        for other in ({"head_repository": {"id": 2}}, {"head_repository": None}, {"repository": None},
                      {"event": "push"}, {"path": ".github/workflows/mine.yml"}, {"event": "workflow_dispatch"}):
            with self.subTest(other):
                self.runs[7] = good | other
                self.assertEqual(self.answer(), (None, None))

    def test_a_closing_check_that_is_red_missing_or_doubled(self) -> None:
        phone, laptop = self.jobs[7]
        for jobs in ([laptop], [phone, phone, laptop], *([phone | {"conclusion": c}, laptop] for c in (
                "failure", "cancelled", "skipped", None))):
            with self.subTest(jobs):
                self.jobs[7] = jobs
                self.assertEqual(self.answer(), (None, 7))

    def test_an_expired_name_or_a_name_that_only_begins_alike(self) -> None:
        name = next(iter(self.left))
        for wrong, number in (({}, 7), ({"expired": True}, None), ({"expired": None}, None),
                              ({"name": name + "0"}, None)):
            found = {"name": name, "expired": False, "workflow_run": {"id": 7}} | wrong

            def get(path: str, only: dict = found) -> dict:
                return {"artifacts": [only]} if "artifacts" in path else self.ask(path)
            with self.subTest(wrong):
                self.assertEqual(cr.find(name, "phone", get, bool, NOW), number)

    def test_an_earlier_report_with_a_test_missing_failed_or_unknown(self) -> None:
        """The reports of the earlier run go through the same check as this run's own."""
        listed = [{"id": i, "file": "a", "name": i, "went": "expected"} for i in ("one", "two")]
        self.assertEqual(cp.problems("success", listed, {"phone-1": listed}), [])
        for reports in ({}, {"phone-1": listed[:1]}, {"phone-1": listed, "phone-2": listed[:1]},
                        {"phone-1": [listed[0], listed[1] | {"went": "skipped"}]},
                        {"phone-1": [*listed, listed[0] | {"id": "three"}]}):
            with self.subTest(reports):
                self.assertTrue(cp.problems("success", listed, reports))


class Clock(Earlier):
    def test_twelve_hours_and_the_same_day_everywhere(self) -> None:
        for began, now, good in (
                ("2026-12-29T07:00:00Z", "2026-12-29T18:59:00Z", True),
                ("2026-12-29T07:00:00Z", "2026-12-29T19:00:00Z", False),   # twelve hours
                ("2026-12-29T23:50:00Z", "2026-12-30T00:01:00Z", False),   # midnight UTC
                ("2026-12-29T05:59:00Z", "2026-12-29T06:01:00Z", False),   # midnight in Chicago
                ("2026-12-29T06:59:00Z", "2026-12-29T07:01:00Z", False),   # midnight in Denver
                ("2026-07-01T04:59:00Z", "2026-07-01T05:01:00Z", False),   # midnight in Chicago in summer
                ("2026-12-29T10:00:00Z", "2026-12-29T09:59:00Z", False)):  # not yet begun
            with self.subTest(began=began, now=now):
                self.runs[7]["created_at"], self.now = began, datetime.fromisoformat(now)
                self.assertEqual(self.answer(), (7, 7) if good else (None, None))

    def test_midnight_while_waiting(self) -> None:
        self.runs[7] |= {"status": "in_progress", "conclusion": None, "created_at": "2026-12-29T23:30:00Z"}
        self.now = datetime.fromisoformat("2026-12-29T23:55:00Z")

        def later() -> None:
            self.runs[7] |= {"status": "completed", "conclusion": "success"}
            self.now = datetime.fromisoformat("2026-12-30T00:01:00Z")
        self.later = later
        self.assertEqual((self.answer(), self.naps), ((None, None), 1))

    def test_every_zone_the_click_tests_name_is_watched(self) -> None:
        zone = re.compile(r"\b(?:America|Europe|Asia|Africa|Australia|Pacific|Atlantic)/[A-Z]\w+")
        said = {z for f in [ROOT / "web/playwright.config.ts", *(ROOT / "web/tests/e2e").rglob("*.ts"),
                            *(ROOT / "web/tests/fixtures").rglob("*.ts")] for z in zone.findall(f.read_text())}
        self.assertTrue(said)
        self.assertLessEqual(said, {str(z) for z in cr.DAYS})


class StillGoing(Earlier):
    def setUp(self) -> None:
        super().setUp()
        self.runs[7] |= {"status": "in_progress", "conclusion": None}

    def test_a_run_of_the_same_files_is_waited_for_and_used(self) -> None:
        self.later = lambda: self.naps == 3 and self.runs[7].update(status="completed", conclusion="success")
        self.assertEqual((self.answer(), self.naps), ((7, 7), 3))

    def test_it_ends_red_or_one_of_its_jobs_is_red_already(self) -> None:
        self.later = lambda: self.runs[7].update(status="completed", conclusion="failure")
        self.assertEqual((self.answer(), self.naps), ((None, None), 1))
        self.runs[7] |= {"status": "in_progress", "conclusion": None}
        self.jobs[7][0]["conclusion"], self.naps = "failure", 0
        self.assertEqual((self.answer(), self.naps), ((None, None), 0))

    def test_no_waiting_for_other_files_and_no_waiting_for_ever(self) -> None:
        self.assertEqual((self.answer(), self.naps), ((None, None), cr.MAX_WAIT_SEC // cr.PAUSE_SEC))
        self.runs[7]["head_sha"], self.naps = self.red, 0
        self.assertEqual((self.answer(), self.naps), ((None, None), 0))

    def test_a_newer_push(self) -> None:
        """One with other files ends this run. One with the same files waits for this run, so this one goes on."""
        self.runs[7]["head_sha"] = self.red
        self.runs[11] = self.a_run(11, self.code, status="queued", conclusion=None)
        self.assertEqual((self.answer(), self.naps), ((None, None), 0))
        self.runs[11]["head_sha"] = self.newer
        with self.assertRaises(cr.Superseded):
            self.answer()

    def test_github_misses_a_beat(self) -> None:
        def look() -> None:
            tries.append(1)
            if len(tries) < enough:
                raise OSError
        for enough, fine in ((cr.TRIES, True), (cr.TRIES + 1, False)):
            tries: list[int] = []
            with self.subTest(enough), contextlib.nullcontext() if fine else self.assertRaises(OSError):
                cr.wait(look, lambda _seconds: None)
        with self.assertRaises(OSError):  # not a plain "no": only this kind is asked again
            cr.fetch("0" * 40)

    def test_one_missed_call_does_not_start_the_tests(self) -> None:
        done = {"status": "completed", "conclusion": "success"}
        for which, ended, miss in itertools.product(("ask", "git"), (True, False), range(1, 9)):
            seen: list[bool] = []

            def flaky(*args: str, real: object = getattr(cr, which), miss: int = miss, seen: list = seen) -> object:
                seen.append(args[0] == "fetch" or real == self.ask)
                if not seen[-1] or sum(seen) != miss:
                    return real(*args)
                if real == self.ask:
                    raise OSError
                return mock.Mock(returncode=1)
            self.runs[7] |= done if ended else {"status": "in_progress", "conclusion": None}
            self.later = lambda: self.runs[7].update(done)
            with self.subTest(which=which, ended=ended, miss=miss), mock.patch.object(cr, which, flaky):
                self.assertEqual(self.answer(), (7, 7))

    def test_what_is_said_when_nothing_is_sure(self) -> None:
        def said() -> tuple[int, str]:
            with mock.patch("sys.argv", ["x", "find", "--screens", SCREENS]), \
                    contextlib.redirect_stdout(io.StringIO()) as out:
                return cr.main(), out.getvalue()
        nothing = (0, "phone=\nlaptop=\n")
        self.runs[7] |= {"status": "completed", "conclusion": "success"}
        self.assertEqual(said(), (0, "phone=7\nlaptop=7\n"))
        for env in ({"GITHUB_RUN_ATTEMPT": "2"}, {"GITHUB_EVENT_NAME": "push"}, {"ImageVersion": ""}):
            with self.subTest(env), mock.patch.dict(os.environ, env):
                self.assertEqual(said(), nothing)
        with mock.patch.object(cr, "ask", side_effect=OSError):
            self.assertEqual(said(), nothing)


if __name__ == "__main__":
    unittest.main()
