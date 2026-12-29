#!/usr/bin/env python3
"""A kept proof is used again only while nothing it covers has changed. Every way it could be used wrongly is tried."""

import sys
import unittest
from datetime import UTC, datetime, timedelta
from unittest import mock

import saas_checks as sc
import saas_reuse
from saas_test_base import ME, OTHER, REG, SITE, Harness

CID, TWIN = "SAAS-040", "SAAS-106"
DAYS = 30
BOOK = {
    "limits": {"days": 365, "switches": 14, "accounts": DAYS},
    "areas": {"notes": [".blueprint/**"], "work": ["a.txt"], "covered": ["web/**"], "both": ["web/tests/**"]},
    "checks": {CID: {"days": DAYS, "cannot_touch": ["notes", "work", "both"], "because": "a rule for these tests"}},
}
START = datetime(2026, 1, 1, tzinfo=UTC)  # the day the test repository's first commit is made
SAW = "tracker:Handoffs | saw: the backup was restored to an empty copy and every count was the same"
SHORT = '"open | where: /x | saw: the restore left three tables short | no worse: only a label changes in this one"'


class Base(Harness):
    def setUp(self) -> None:
        self.day(0)
        super().setUp()
        self.git("checkout", "-q", "main")
        self.commit(saas_reuse.LIST_NAME, sc.REGISTRY.read_text())  # a proof is held to its check's row in this list
        self.git("checkout", "-q", "work")
        self.git("merge", "-q", "main", "-m", "x")
        self.made_on = self.sha = self.git("rev-parse", "HEAD")
        self.clock(20)
        self.first = self.git("rev-parse", "main")
        patch = mock.patch.object(sc, "rules", lambda: BOOK)
        patch.start()
        self.addCleanup(patch.stop)

    def day(self, n: int) -> None:
        """Commits made from now on carry this day."""
        patch = mock.patch.dict("os.environ", {"GIT_COMMITTER_DATE": (START + timedelta(days=n)).isoformat()})
        patch.start()
        self.addCleanup(patch.stop)

    def clock(self, days: float) -> None:
        patch = mock.patch.object(saas_reuse, "now", lambda: START + timedelta(days=days))
        patch.start()
        self.addCleanup(patch.stop)

    def proof(self, **change) -> str:
        said = {"check": CID, "commit": self.first, "seen_at": "2026-01-02T12:00:00Z",
                "look": f'"holds | where: {SAW}"', "evidence": f"[{SITE}/actions/runs/1]", "built_by": ME,
                "reviewed_by": OTHER, **change}
        return "\n".join(f"{k}: {v}" for k, v in said.items() if v is not None)

    def path(self, name: str = "old") -> str:
        return f"{saas_reuse.KEPT}{CID}/{name}.yaml"

    def keep(self, day: int = 2, name: str = "old", **change) -> str:
        """Put a proof on main that day, and bring main into the branch."""
        text = self.proof(**change)
        self.day(day)
        self.git("checkout", "-q", "main")
        self.commit(self.path(name), text)
        self.git("checkout", "-q", "work")
        self.git("merge", "-q", "main", "-m", "x")
        return self.path(name)

    def edit(self, *paths: str) -> None:
        for path in paths:
            self.made_on = self.sha = self.commit(path, "changed")

    def reuse(self, proof: str, cid: str = CID) -> str:
        return " ".join(self.found({**self.answers(), cid: {"status": "reused", "proof": proof}}))

    def refused(self, proof: str) -> str:
        """The same question asked of the reuse code alone, for the long lists."""
        return saas_reuse.reuse_problem(CID, proof, "main", BOOK) or ""


class Kept(Base):
    def test_a_good_proof_is_reused(self) -> None:
        self.assertEqual(self.reuse(self.keep()), "")
        self.assertEqual(sc.proven(REG, "main", BOOK), {CID})

    def test_a_file_that_can_not_touch_it_changes_nothing(self) -> None:
        path = self.keep()
        self.edit("a.txt")
        self.assertEqual(self.reuse(path), "")

    def test_a_covered_file_changed(self) -> None:
        path = self.keep()
        self.edit("web/lib/a.ts")
        self.assertIn("web/lib/a.ts changed since (covered)", self.reuse(path))

    def test_a_file_in_two_areas_is_harmless_only_in_both(self) -> None:
        path = self.keep()
        self.edit("web/tests/a.ts")
        self.assertIn("web/tests/a.ts changed since (covered)", self.reuse(path))

    def test_a_file_no_area_names(self) -> None:
        path = self.keep()
        self.edit("brand-new/a.py")
        self.assertIn("brand-new/a.py changed since, and no area names it", self.reuse(path))

    def test_a_covered_file_removed_or_moved(self) -> None:
        self.git("checkout", "-q", "main")
        self.first = self.commit("web/lib/a.ts", "a file long enough for git to call this a move and not two files")
        path = self.keep()
        self.git("mv", "web/lib/a.ts", "a.txt", "-f")
        self.git("commit", "-qm", "x")
        self.made_on = self.sha = self.git("rev-parse", "HEAD")
        self.assertIn("web/lib/a.ts changed since", self.reuse(path))

    def test_a_change_that_reached_main_after_it(self) -> None:
        path = self.keep()
        self.git("checkout", "-q", "main")
        self.commit("web/lib/a.ts", "someone else's")
        self.assertEqual(sc.proven(REG, "main", BOOK), set())
        self.git("checkout", "-q", "work")
        self.git("merge", "-q", "main", "-m", "x")
        self.assertIn("web/lib/a.ts changed since", self.reuse(path))

    def test_too_old(self) -> None:
        path = self.keep()  # seen at noon on day 1
        self.clock(1.5 + DAYS)
        self.assertEqual(self.reuse(path), "")
        self.clock(1.6 + DAYS)
        self.assertIn(f"older than {DAYS} days", self.reuse(path))

    def test_a_time_that_can_not_be_right(self) -> None:
        for n, seen in enumerate(("2025-12-31T23:59:00Z", "2026-01-02T12:00:00", "2026-01-02", "soon")):
            path = self.keep(day=2 + n, name=f"t{n}", seen_at=seen)
            self.assertIn("seen_at must be", self.refused(path) or "it was accepted", seen)

    def test_a_proof_that_can_not_be_read(self) -> None:
        for n, seen in enumerate(("2026-13-45T00:00:00Z", "'", "2026-01-02T12:00:00Z\n[a]: b")):
            self.assertIn("a kept proof holds exactly", self.refused(self.keep(day=2 + n, name=f"r{n}", seen_at=seen)))

    def test_seen_after_it_landed(self) -> None:
        path = self.keep(day=2, seen_at="2026-01-04T00:00:00Z")
        self.assertIn("before it reached main", self.reuse(path))

    def test_a_proof_that_is_not_whole(self) -> None:
        bad = {"nobody reviewed it": {"reviewed_by": None}, "its own reviewer": {"reviewed_by": ME},
               "no such people": {"built_by": "me", "reviewed_by": "you"}, "another check": {"check": TWIN},
               "a short commit": {"commit": "abc1234"}, "no links": {"evidence": "[]"},
               "not a link": {"evidence": "[x]"},
               "its own days": {"days": 365}, "a vague look": {"look": '"it is fine"'},
               "a look at nowhere": {"look": '"holds | where: everywhere | saw: every count was the same as before"'},
               "a look that failed": {"look": '"holds | where: /x | saw: the restore failed and was left there"'},
               "a word twice": {"built_by": f"{ME}\nbuilt_by: {OTHER}"}}
        for n, (name, change) in enumerate(bad.items()):
            path = self.keep(day=2 + n, name=f"b{n}", **change)
            self.assertIn("can't be reused", self.refused(path), name)

    def test_a_commit_that_is_not_in_this_code(self) -> None:
        self.git("checkout", "-qb", "elsewhere", "main")
        lost = self.commit("a.txt", "3")
        self.git("checkout", "-q", "work")
        self.assertIn("a commit that is not in this code", self.reuse(self.keep(commit=lost)))
        self.assertIn("a commit that is not in this code", self.reuse(self.keep(day=3, name="new", commit="f" * 40)))

    def test_only_the_newest_counts(self) -> None:
        old = self.keep(day=2, name="z")
        new = self.keep(day=3, name="a")
        self.assertIn(f"the newest kept proof is {new}", self.reuse(old))
        self.assertEqual(self.reuse(new), "")

    def test_the_newest_says_open(self) -> None:
        old = self.keep(day=2)
        new = self.keep(day=3, name="new", look=SHORT)
        self.assertIn("the newest kept proof is", self.reuse(old))
        self.assertIn("the newest look says open", self.reuse(new))
        self.assertEqual(sc.proven(REG, "main", BOOK), set())

    def test_a_broken_new_one_is_not_passed_over_for_a_good_old_one(self) -> None:
        old = self.keep(day=2)
        self.keep(day=3, name="new", check=TWIN)
        self.assertIn("the newest kept proof is", self.reuse(old))
        self.assertEqual(sc.proven(REG, "main", BOOK), set())

    def test_no_proof_on_main(self) -> None:
        for said in ("", self.path(), "a.txt"):
            self.assertIn("no kept proof of it is on main", self.reuse(said))

    def test_a_proof_from_this_pull_request(self) -> None:
        self.day(2)
        self.commit(self.path("work"), self.proof())
        found = self.reuse(self.path("work"))
        self.assertIn("no kept proof of it is on main", found)
        self.assertIn("the inspector's verdict must sign for it by name", found)

    def adding(self, *signs: str, name: str = "work", **change) -> str:
        self.day(2)
        self.commit(self.path(name), self.proof(**change))
        self.made_on = self.git("rev-parse", "HEAD")  # the inspector reads a commit that holds the file
        record = {**self.record(self.answers()), "steps": self.steps(signs=signs)}
        return " ".join(sc.problems(REG, record, "main", self.get))

    def test_a_signed_proof_may_be_added(self) -> None:
        self.assertEqual(self.adding(self.path("work")), "")

    def test_an_open_one_may_be_added_unsigned(self) -> None:
        self.assertEqual(self.adding(look=SHORT), "")

    def test_a_signature_does_not_mend_a_bad_one(self) -> None:
        self.assertIn("not SAAS-040", self.adding(self.path("work"), check=TWIN))
        self.assertIn("SAAS-040/deep/x.yaml", self.adding(self.path("deep/x"), name="deep/x"))

    def test_a_check_the_rules_do_not_list(self) -> None:
        self.assertIn("whole_app.yaml doesn't list it", self.reuse(self.keep(), TWIN))

    def test_what_a_github_job_covers_is_never_reused(self) -> None:
        self.assertIn("its test runs on every change", self.reuse(self.keep(), "SAAS-001"))

    def test_a_step_is_never_reused(self) -> None:
        for step in ("STEP-12", "STEP-13"):
            self.assertIn(step, self.reuse(self.keep(name=step), step))

    def test_proven_can_not_be_answered_open_while_fresh(self) -> None:
        self.keep()
        said = f"{CID}: open | where: /x | saw: the restore has some way to go yet | no worse: only a label changes"
        shown = ".blueprint/proof/mini-app/open.yaml"
        self.commit(shown, said)
        answers = {**self.answers(), CID: {"status": "looked", "why": "it is open across the app", "proof": shown}}
        self.assertIn("the look says open", " ".join(self.found(answers)))
        self.clock(2 + DAYS)
        self.assertEqual(self.found(answers), [])


class Rules(Base):
    def book(self, **change) -> list[str]:
        checks = {CID: {**BOOK["checks"][CID], **change}}
        return saas_reuse.rule_problems({**BOOK, "checks": checks}, {c["id"]: c for c in REG["checks"]}, sc.BY_JOB)

    def test_the_real_rules_hold_no_mistake(self) -> None:
        checks = {c["id"]: c for c in REG["checks"]}
        real = saas_reuse.rules()
        self.assertEqual(saas_reuse.rule_problems(real, checks, sc.BY_JOB), [])
        self.assertTrue(real["checks"])

    def test_a_mistake_in_the_rules(self) -> None:
        self.assertEqual(self.book(), [])
        for change in ({"days": 366}, {"days": 0}, {"days": True}, {"days": "30"}, {"days": 15, "switches": ["any"]},
                       {"days": 31, "accounts": ["x"]}, {"cannot_touch": ["nowhere"]}, {"because": "ok"}, {"until": 1}):
            self.assertTrue(self.book(**change), change)
        for cid in ("SAAS-001", "STEP-12", "SAAS-999"):  # one GitHub tests, a step, and one that isn't there
            book = {**BOOK, "checks": {cid: BOOK["checks"][CID]}}
            self.assertTrue(saas_reuse.rule_problems(book, {c["id"]: c for c in REG["checks"]}, sc.BY_JOB), cid)

    def test_one_mistake_and_nothing_is_reused(self) -> None:
        path = self.keep()
        broken = {**BOOK, "checks": {**BOOK["checks"], TWIN: {"days": 9999}}}
        with mock.patch.object(sc, "rules", lambda: broken):
            self.assertIn("can't be reused", self.reuse(path))

    def test_a_pull_request_can_not_loosen_the_rules_for_itself(self) -> None:
        self.commit(saas_reuse.RULES_NAME, "checks: {}")
        self.made_on = self.git("rev-parse", "HEAD")
        self.assertTrue(saas_reuse.rules()["checks"])  # the copy beside the judge is read, never the branch's
        record = self.record(self.answers())
        self.assertIn("must sign for it by name", " ".join(sc.book_problems(record, "main", REG["checks"])))
        record["steps"] = self.steps(signs=(saas_reuse.RULES_NAME,))
        self.assertEqual(sc.book_problems(record, "main", REG["checks"]), [])


if __name__ == "__main__":
    sys.exit(unittest.main())
