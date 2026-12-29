#!/usr/bin/env python3
"""Ways a kept proof was once accepted when it shouldn't be. Each test here stays one of them closed."""

import copy
import sys
import unittest
from unittest import mock

import saas_checks as sc
import saas_reuse
from saas_reuse_test import CID, SAW, SHORT, TWIN, Base
from saas_test_base import INSPECTOR, REG

ROWS = {c["id"]: c for c in REG["checks"]}


class Gaps(Base):
    def real(self) -> None:
        """Main's true rules, with the test repository's own a.txt made harmless to every check."""
        book = copy.deepcopy(saas_reuse.rules())
        book["areas"]["fixture"] = ["a.txt"]
        for rule in book["checks"].values():
            rule["cannot_touch"] = [*rule["cannot_touch"], "fixture"]
        patch = mock.patch.object(sc, "rules", lambda: book)
        patch.start()
        self.addCleanup(patch.stop)
        self.book = book

    def kept(self, cid: str, name: str = "old", day: int = 2, **change) -> str:
        """Put a proof of any check on main."""
        path = f"{saas_reuse.KEPT}{cid}/{name}.yaml"
        text = self.proof(check=cid, **change)
        self.day(day)
        self.git("checkout", "-q", "main")
        self.commit(path, text)
        self.git("checkout", "-q", "work")
        self.git("merge", "-q", "main", "-m", "x")
        return path

    def add(self, signs: bool = True, by: str = INSPECTOR, path: str = "", **change) -> str:
        """What the gate says to a proof added here; signed for by name unless told not to."""
        path = path or self.path("work")
        self.day(2)
        self.commit(path, self.proof(**change))
        self.made_on = self.git("rev-parse", "HEAD")
        return self.judged(path if signs else "", by)

    def judged(self, sign: str, by: str = INSPECTOR) -> str:
        record = {**self.record(self.answers()), "steps": self.steps(signs=(sign,) if sign else ())}
        record["steps"]["NP-4"]["evidence"][0]["by"] = by
        return " ".join(sc.problems(REG, record, "main", self.get))


class Order(Gaps):
    def test_an_older_look_that_lands_later_does_not_replace_a_newer_one(self) -> None:
        new = self.keep(day=5, name="newer", look=SHORT, seen_at="2026-01-05T12:00:00Z")
        late = self.keep(day=6, name="late", seen_at="2026-01-02T12:00:00Z")
        self.assertIn(f"the newest kept proof is {new}", self.reuse(late))

    def test_an_unreadable_date_counts_from_its_landing(self) -> None:
        self.keep(day=2)
        bad = self.keep(day=3, name="bad", seen_at="soon")
        self.assertIn("seen_at must be", self.reuse(bad))
        good = self.keep(day=4, name="good", seen_at="2026-01-04T12:00:00Z")
        self.assertEqual(self.reuse(good), "")


class Signed(Gaps):
    def test_the_inspector_can_not_sign_their_own_proof(self) -> None:
        self.assertIn("the session that proved it", self.add(built_by=INSPECTOR))

    def test_words_changed_after_the_signature(self) -> None:
        self.add(look=SHORT)
        inspected = self.made_on
        self.commit(self.path("work"), self.proof())
        self.assertEqual(self.made_on, inspected)
        self.assertIn("differs from what the inspector signed", self.judged(self.path("work")))

    def test_a_commit_from_before_the_file(self) -> None:
        self.day(2)
        self.commit(self.path("work"), self.proof())
        self.assertIn("differs from what the inspector signed", self.judged(self.path("work")))


class Copied(Gaps):
    def test_one_look_reused_across_departments(self) -> None:
        self.real()
        said = {cid: {"status": "reused", "proof": self.kept(cid)} for cid in (CID, TWIN)}
        self.assertIn("one look copied across 2 departments", " ".join(self.found({**self.answers(), **said})))

    def test_an_added_one_that_copies_main_s(self) -> None:
        self.real()
        self.kept(TWIN)
        self.assertIn("one look copied across 2 departments", self.add())

    def test_two_added_together(self) -> None:
        self.real()
        twin = f"{saas_reuse.KEPT}{TWIN}/work.yaml"
        self.day(2)
        self.commit(twin, self.proof(check=TWIN, look=SHORT))
        self.assertIn("one look copied across 2 departments", self.add(look=SHORT))

    def test_old_copies_on_main_block_nobody_else(self) -> None:
        self.real()
        self.kept(CID)
        self.kept(TWIN)
        self.assertEqual(self.found(self.answers()), [])
        other = f'"holds | where: {SAW} on a second try"'
        self.assertEqual(self.add(look=other), "")


class Worded(Gaps):
    def reword(self, **change) -> str:
        """The proof's answer once the check's row says this."""
        book = {"days": 30, "cannot_touch": ["notes", "work", "list"], "because": "a rule for these tests"}
        areas = {"notes": [".blueprint/**"], "work": ["a.txt"], "list": ["scripts/**"]}
        self.old = self.old if hasattr(self, "old") else self.keep()
        rows = [{**c, **change} if c["id"] == CID else c for c in REG["checks"]]
        self.edit_list(saas_reuse.yaml.safe_dump({**REG, "checks": rows}))
        return saas_reuse.reuse_problem(CID, self.old, "main", {"checks": {CID: book}, "areas": areas}) or ""

    def edit_list(self, text: str) -> None:
        self.commit(saas_reuse.LIST_NAME, text)

    def test_a_check_reworded(self) -> None:
        self.assertIn("own wording changed", self.reword(name="something else entirely"))

    def test_how_far_it_has_got_is_not_its_wording(self) -> None:
        self.assertEqual(self.reword(state="proven", proof="a.txt"), "")

    def test_a_list_that_can_not_be_read(self) -> None:
        old = self.keep()
        self.edit_list("checks: [")
        book = {"days": 30, "cannot_touch": ["list"], "because": "a rule for these tests"}
        areas = {"list": ["scripts/**", "a.txt"]}
        found = saas_reuse.reuse_problem(CID, old, "main", {"checks": {CID: book}, "areas": areas})
        self.assertIn("check list can't be read", found or "")


class Held(Gaps):
    def test_a_kept_proof_on_main_is_not_changed(self) -> None:
        path = self.keep(look=SHORT)
        self.day(3)
        self.commit(path, self.proof())
        self.assertIn(f"{path}: a kept proof on main is never changed or removed", self.judged(path))

    def test_a_kept_proof_on_main_is_not_removed_or_moved(self) -> None:
        path = self.keep(look=SHORT)
        self.git("mv", path, self.path("moved"))
        self.git("commit", "-qm", "x")
        self.assertIn(f"{path}: a kept proof on main is never changed or removed", self.judged(path))


class Areas(Gaps):
    def test_what_the_gate_runs_ends_the_light_checks_proof(self) -> None:
        self.real()
        rule, areas = self.book["checks"]["SAAS-199"], self.book["areas"]
        for path in ("web/package.json", "web/.dependency-cruiser.cjs", "web/eslint/one-export.mjs",
                     "web/scripts/magic-numbers.mjs", "web/scripts/payment-drill/cases.mjs", "web/supabase/config.toml",
                     "web/supabase/migrations/9_rules.sql", "web/supabase/test/auth_stub.sql"):
            self.assertIn("gate-runs", saas_reuse.touched({path}, rule, areas) or "it was harmless", path)
        for path in ("web/lib/a.ts", "web/app/(app)/page.tsx", "web/tests/unit/a.test.mjs"):
            self.assertIsNone(saas_reuse.touched({path}, rule, areas), path)
        for cid in ("SAAS-040", "SAAS-106", "SAAS-144"):
            self.assertIsNone(saas_reuse.touched({"web/package.json"}, self.book["checks"][cid], areas), cid)
        self.assertEqual(rule["days"], 14)

    def test_a_plan_kept_here_ends_the_one_tracker_proof(self) -> None:
        book = saas_reuse.rules()
        areas, checks = book["areas"], book["checks"]
        for path in (".blueprint/roadmap/roadmap.yaml", "scripts/sync_roadmap.py",
                     "web/app/(studio)/studio/roadmap/page.tsx", "web/src/core/i18n/en-roadmap.ts",
                     "web/src/features/admin-studio/components/roadmap-board.tsx",
                     "web/src/features/admin-studio/domain/roadmap-view.ts"):
            self.assertIn("roadmap", saas_reuse.touched({path}, checks["SAAS-141"], areas) or "it was harmless", path)
        for cid, rule in checks.items():
            if cid != "SAAS-141" and "notes" in rule["cannot_touch"]:
                self.assertIsNone(saas_reuse.touched({".blueprint/roadmap/roadmap.yaml"}, rule, areas), cid)
        self.assertTrue(all(c in ROWS for c in checks))


if __name__ == "__main__":
    sys.exit(unittest.main())
