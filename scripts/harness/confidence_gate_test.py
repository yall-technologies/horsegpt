#!/usr/bin/env python3
"""The score is the owner's, nothing risky reaches 90, and the groups never share a file.
Usage: python3 scripts/harness/confidence_gate_test.py"""

import json
import os
import tempfile
import time
import unittest
from pathlib import Path

import yaml

import confidence_gate as cg
import pieces as pc

RULES = cg.settings()
A, B, C = ("a" * 40, "b" * 40, "c" * 40)


def piece(number: int = 1, files=("web/app/(app)/barn/page.tsx",), **more) -> pc.Piece:
    given = {"lines": 40, "failed": 0, "needs_person": (), **more}
    return pc.Piece(number, f"Piece {number}", f"b{number}", f"{number:040x}", frozenset(files), **given)


class Score(unittest.TestCase):
    def test_a_small_safe_screen_goes_live_by_itself(self) -> None:
        self.assertEqual(cg.route(piece(), RULES), (cg.LIVE, 100, []))

    def test_a_piece_nobody_looked_into_never_goes_by_its_score(self) -> None:
        self.assertEqual(cg.route(pc.Piece(1, "", "b", A, frozenset(["web/a.tsx"]), 1, failed=0), RULES)[0], cg.CARD)

    def test_risky_files_always_wait_for_a_person(self) -> None:
        for f in ("web/supabase/migrations/20270101_x.sql", "web/supabase/undo/UNDO_x.sql", "web/supabase/config.toml",
                  "web/proxy.ts", "web/app/auth/callback/route.ts", "web/src/features/accounts-signin/index.ts",
                  "web/src/core/access/layers.ts", "web/src/core/policy/settings.ts", "web/lib/Auth-Helper.ts",
                  "web/src/features/plans-billing/domain/x.ts", "web/app/api/stripe/webhook/route.ts",
                  "web/app/(app)/wallet/send/page.tsx", "web/app/(app)/pay/page.tsx", "web/lib/money-plus.ts",
                  "web/lib/invoices.ts", "web/.env.example", "web/src/core/config/env.ts", "scripts/backup_crypto.py",
                  "web/app/legal/requests/page.tsx"):
            with self.subTest(f):
                kind, points, why = cg.route(piece(files=[f]), RULES)
                self.assertEqual(kind, cg.ALONE)
                self.assertLessEqual(points, 60)
                self.assertIn(f, " ".join(why))

    def test_machinery(self) -> None:
        for f in ("AGENTS.yaml", "scripts/harness/quiet.py", ".github/clock/tick.py", "web/eslint/rules.mjs"):
            with self.subTest(f):
                self.assertEqual(cg.route(piece(files=[f]), RULES)[:2], (cg.ALONE, 70))

    def test_it_never_scores_itself(self) -> None:
        for f in ("scripts/harness/confidence_gate.py", "scripts/harness/hub.py", "scripts/harness/batch_checks.py",
                  ".blueprint/speed/auto_approve.yaml", "scripts/playbook/saas_checks.py",
                  ".github/workflows/gate.yml"):
            with self.subTest(f):
                self.assertEqual(cg.route(piece(files=[f, "web/a.ts"]), RULES)[:2], (cg.ALONE, None))
        here = {f"scripts/harness/{p.name}" for p in Path(cg.__file__).parent.glob("*.py")}
        used = {f for f in here if f.endswith(("pieces.py", "hub.py", "confidence_gate.py", "batch_merge.py",
                                               "batch_checks.py", "plain.py", "telling.py"))}
        self.assertTrue(all(cg.hit([f], cg.ITSELF) for f in used) and len(used) == 7)

    def test_big_and_failed(self) -> None:
        many = [f"web/lib/f{i}.ts" for i in range(13)]
        for p, points in ((piece(lines=400), 100), (piece(lines=401), 75), (piece(files=many[:12]), 100),
                          (piece(files=many), 75), (piece(failed=1), 100), (piece(failed=2), 80),
                          (piece(failed=None), 80), (piece(failed=2, lines=900), 55)):
            with self.subTest(points=points):
                self.assertEqual(cg.score(p, RULES)[0], points)

    def test_the_edges_of_the_groups(self) -> None:
        self.assertEqual(cg.route(piece(failed=2), RULES)[0], cg.CARD)
        self.assertEqual(cg.route(piece(failed=None), RULES)[0], cg.CARD)
        self.assertEqual(cg.route(piece(lines=401), RULES)[0], cg.ALONE)

    def test_outside_code_goes_alone_whatever_it_scores(self) -> None:
        for f in ("web/package.json", "web/package-lock.json", "tools/Cargo.lock"):
            with self.subTest(f):
                self.assertEqual(cg.route(piece(files=[f]), RULES)[0], cg.ALONE)

    def test_unfinished_or_empty_gets_no_score(self) -> None:
        self.assertEqual(cg.route(piece(waits_for=("no review",)), RULES), (cg.NOT_YET, None, ["no review"]))
        self.assertEqual(cg.route(piece(files=()), RULES)[0], cg.NOT_YET)

    def test_settings_can_be_stricter_never_looser(self) -> None:
        def after(change) -> dict:
            rules = yaml.safe_load(cg.SETTINGS.read_text())
            change(rules)
            with tempfile.TemporaryDirectory() as held:
                file = Path(held) / "s.yaml"
                file.write_text(yaml.safe_dump(rules))
                return cg.settings(file)
        after(lambda r: r.update(live_by_itself_at=95, most_together=2))
        for bad in (lambda r: r.update(live_by_itself_at=85), lambda r: r.update(one_card_at=70),
                    lambda r: r.update(most_together=5), lambda r: r["points_off"]["risky"].update(points=5),
                    lambda r: r["points_off"]["risky"].update(paths=["x"]),
                    lambda r: r["points_off"]["big"].update(over_lines=4000),
                    lambda r: r["points_off"]["failed_reviews"].update(more_than=9)):
            with self.assertRaises(SystemExit):
                after(bad)


class Groups(unittest.TestCase):
    def numbers(self, *pieces: pc.Piece, split=frozenset()) -> list[list[int]]:
        return [[p.number for p in g] for g in cg.batches(list(pieces), 4, split)]

    def test_no_shared_file_and_never_more_than_four(self) -> None:
        self.assertEqual(self.numbers(*(piece(i, [f"web/{i}.ts"]) for i in range(1, 7))), [[1, 2, 3, 4], [5, 6]])
        self.assertEqual(self.numbers(piece(1, ["web/a", "web/x"]), piece(2, ["web/x", "web/b"]), piece(3, ["web/c"])),
                         [[1, 3], [2]])

    def test_the_same_file_in_disguise(self) -> None:
        self.assertEqual(self.numbers(piece(1, ["web/Horse.ts"]), piece(2, ["web/horse.ts"])), [[1], [2]])
        self.assertEqual(self.numbers(piece(1, ["web/horse"]), piece(2, ["web/horse/page.tsx"])), [[1], [2]])
        self.assertEqual(self.numbers(piece(1, ["web/horse/page.tsx"]), piece(2, ["web/horse"])), [[1], [2]])

    def test_a_piece_from_a_failed_batch_goes_alone(self) -> None:
        one, two, three = (piece(i, [f"web/{i}.ts"]) for i in (1, 2, 3))
        self.assertEqual(self.numbers(one, two, three, split=frozenset([one.commit, two.commit])), [[1], [2], [3]])

    def test_one_card_for_one_yes(self) -> None:
        group = [piece(i, [f"web/{i}.ts"], failed=2) for i in (1, 2, 3, 4)]
        text = cg.shown(group, RULES, frozenset(), cards=True)
        self.assertEqual(text.count("---- card ----"), 1)
        self.assertTrue(all(f"(#{i}, 80 of 100)" in text and f"{i:040x}" in text for i in (1, 2, 3, 4)))


class History(unittest.TestCase):
    ROWS = [["t", f"NOT VERIFIED for commit {A}, PR 7", "x"], ["t", "reviewer", f"FAILED at {B}", "x"],
            ["t", f"VERIFIED for commit {C} (answers the NOT VERIFIED row)", "x"],
            ["t", "NOT VERIFIED YET: PR 7", "x"], ["t", "WORKING on PR 7, after NOT VERIFIED", "x"],
            ["t", "NOT VERIFIED: PR 71", "x"]]

    def test_verdicts(self) -> None:
        said = cg.verdicts(self.ROWS)
        self.assertEqual([(ok, commit) for ok, commit, _ in said], [(False, A), (False, B), (True, C), (False, "")])

    def test_failures_follow_the_commits_to_a_new_number(self) -> None:
        said = cg.verdicts(self.ROWS)
        self.assertEqual(cg.failed_reviews(said, 7, set()), 1)
        self.assertEqual(cg.failed_reviews(said, 99, {A, B, C}), 2)
        self.assertEqual(cg.failed_reviews(said, 99, set()), 0)

    def test_old_rows_are_refused(self) -> None:
        with tempfile.TemporaryDirectory() as held:
            file = Path(held) / "h.json"
            file.write_text(json.dumps({"range": "x", "values": self.ROWS}))
            self.assertEqual(len(cg.fresh_rows(file, 60)), len(self.ROWS))
            hours_ago = time.time() - 2 * 60 * 60
            os.utime(file, (hours_ago, hours_ago))
            with self.assertRaises(SystemExit):
                cg.fresh_rows(file, 60)
        self.assertIsNone(cg.fresh_rows(None, 60))


if __name__ == "__main__":
    unittest.main()
