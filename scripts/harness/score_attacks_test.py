#!/usr/bin/env python3
"""The attacks an outside reviewer got through the first version of the score (Handoffs, 2026-12-29 03:07 UTC), and what
stops each now. Same stand-in for GitHub as batch_merge_test.py. The last class reads this repository's real history.
Usage: python3 scripts/harness/score_attacks_test.py"""

import unittest
from pathlib import Path
from unittest import mock

import batch_merge as bm
import confidence_gate as cg
import pieces as pc
from batch_merge_test import BEFORE, LATER, LINE, MSG, NOON, PEOPLE, RULES, World
from pieces import Trouble, git
from plain import SCREENS, cant_tell

PICTURE = {"web/public/one.png": "a\n"}
SQL = {"web/supabase/migrations/1_x.sql": "drop table x;\n"}
REAL = Path(__file__).resolve().parents[2]
REAL_MERGE = "5fc763af5d28"  # pull request 316: its record proves 7 checks with "this job"
NOTHING = "Nothing scores high enough"


class Yes(World):
    def owner_batch(self) -> int:
        self.finished(1, SQL)
        self.site.refresh()
        piece = self.site.piece(self.github.pull(1), RULES, self.rows)
        return bm.open_batch(self.site, RULES, [piece], LINE, MSG)

    def test_the_unattended_run_never_merges_on_a_yes(self) -> None:
        self.owner_batch()
        self.assertIn("a person's thread merges it", self.step())
        self.assertEqual(self.github.merges(), 0)
        with self.assertRaises(Trouble):
            bm.merge(self.site, RULES, self.github.pull(501), lambda: None)

    def test_a_batch_from_a_fork_is_not_ours(self) -> None:
        self.finished(1, PICTURE)
        self.step()
        self.github.pulls[501]["fork"] = True
        self.step()
        self.assertEqual(self.github.merges(), 0)
        with self.assertRaises(Trouble):
            bm.merge(self.site, RULES, self.github.pull(501), lambda: None)


class Verdict(World):
    def after(self, text: str) -> str:
        built = self.finished(1, PICTURE)
        self.rows.append(["t", text.format(c=built, s=built[:8]), "x"])
        return self.step()

    def test_the_newest_word_wins(self) -> None:
        self.assertIn(NOTHING, self.after("FAILED, withdraws my VERIFIED: must fix found. Commit {c}, PR 1"))

    def test_a_later_no_by_number_or_short_commit(self) -> None:
        self.assertIn(NOTHING, self.after("NOT VERIFIED for {s}"))
        for word in ("WITHDRAWN: PR 1", "ON HOLD, pull request 1", "READY FOR REVIEW again: PR #1"):
            self.rows[-1][1] = word
            self.assertIn(NOTHING, self.step())
        self.rows[-1][1] = "NOT VERIFIED: PR 12"  # somebody else's
        self.assertIn("Opened", self.step())

    def test_a_newer_no_that_landed_higher_up_still_counts(self) -> None:
        built = self.finished(1, PICTURE)
        for stamp, word in ((LATER, NOTHING), ("no time", NOTHING), (NOON, NOTHING), (BEFORE, "Opened")):
            with self.subTest(stamp):
                self.assertIn(word, self.step([[stamp, f"FAILED: must fix. Commit {built}", "x"], *self.rows]))

    def test_the_row_must_say_the_reviewer_built_none_of_it(self) -> None:
        built = self.finished(1, PICTURE)
        self.rows[-1][1] = f"VERIFIED for commit {built} by session_reviewer. I built this and reviewed it myself"
        self.assertIn(NOTHING, self.step())

    def test_a_no_after_the_join_stops_the_merge(self) -> None:
        built = self.finished(1, PICTURE)
        self.step()
        self.rows.append(["t", f"NOT VERIFIED for commit {built}", "x"])
        self.assertIn("a newer row in Handoffs says NOT VERIFIED", self.step())
        self.assertEqual(self.github.merges(), 0)

    def test_the_row_must_name_the_reviewing_thread(self) -> None:
        built = self.finished(1, PICTURE)
        self.rows[-1][1] = f"VERIFIED for commit {built}. I built this and reviewed it myself"
        self.assertIn(NOTHING, self.step())

    def test_the_builder_may_not_be_the_reviewer(self) -> None:
        with mock.patch("batch_merge_test.PEOPLE", PEOPLE.replace("session_builder", "session_reviewer")):
            self.finished(1, PICTURE)
        self.assertIn(NOTHING, self.step())

    def test_verified_or_not_is_a_question(self) -> None:
        self.assertEqual(cg.verdicts([["t", "VERIFIED or NOT VERIFIED for " + "a" * 40]]), [])

    def test_old_handoffs_stop_the_merge(self) -> None:
        self.finished(1, PICTURE)
        self.step()

        def too_old():
            raise SystemExit("older than 10 minutes")
        with self.assertRaises(SystemExit):
            bm.go_live(self.site, RULES, self.rows, LINE, too_old)
        self.assertEqual(self.github.merges(), 0)


class Checks(World):
    def test_any_red_check_stops_it(self) -> None:
        self.finished(1, PICTURE)
        actions = {"slug": "github-actions"}
        for more in ({"name": "process proof", "conclusion": "failure", "app": actions},
                     {"name": "uuid guard", "conclusion": "timed_out", "app": actions},
                     {"name": "click tests phone", "conclusion": "cancelled", "app": actions},
                     {"name": "gate", "conclusion": "failure", "app": {"slug": "someone-else"}},
                     {"name": "slow one", "conclusion": None, "status": "in_progress", "app": actions}):
            with self.subTest(more["name"]):
                self.github.more = [more]
                self.assertIn(NOTHING, self.step())
        self.github.more, self.github.statuses = [], [{"context": "Vercel", "state": "failure"}]
        self.assertIn(NOTHING, self.step())
        self.assertEqual(self.github.did, [])

    def test_a_skipped_extra_check_is_fine_and_a_rerun_heals_a_cancelled_one(self) -> None:
        self.finished(1, PICTURE)
        self.github.more = [{"name": "Supabase Preview", "conclusion": "skipped"},
                            {"name": "x", "conclusion": "cancelled", "check_suite": {"id": 1}},
                            {"name": "x", "conclusion": "success", "check_suite": {"id": 2}}]
        self.assertIn("Opened", self.step())

    def test_red_in_one_workflow_isnt_hidden_by_green_in_another(self) -> None:
        self.finished(1, PICTURE)
        self.github.more = [{"name": "x", "conclusion": "failure", "check_suite": {"id": 1}},
                            {"name": "x", "conclusion": "success", "check_suite": {"id": 2}}]
        self.assertIn(NOTHING, self.step())

    def test_a_cancelled_batch_may_try_again(self) -> None:
        self.finished(1, PICTURE)
        self.step()
        self.github.red = {(git(self.bare, "rev-parse", LINE).strip(), "gate"): "cancelled"}
        self.assertIn("was cancelled", self.step())
        self.github.red = {}
        self.assertIn("Opened", self.step())


class Merge(World):
    def test_main_moving_while_the_papers_are_read(self) -> None:
        self.finished(1, PICTURE)
        self.step()

        def moved() -> None:
            git(self.root, "checkout", "-q", "main")
            self.save("main", {"web/breaks_it.ts": "x\n"}, new=False)
        with mock.patch.object(self.site, "why_off", side_effect=[None, moved()]):
            self.step()
        self.assertEqual(self.github.merges(), 0)

    def test_main_must_refuse_a_branch_that_is_behind(self) -> None:
        self.finished(1, PICTURE)
        self.step()
        self.github.strict = False
        self.assertIn("behind main", self.step())
        self.assertEqual(self.github.merges(), 0)

    def test_a_failed_message_is_loud_and_told_again(self) -> None:
        self.finished(1, PICTURE)
        self.step()
        self.github.mute = True
        said = self.step()
        self.assertIn("#501 IS MERGED", said)
        self.assertIn("git revert -m 1", said)
        self.github.mute = False
        self.assertIn("Merged into main in #501", self.step())
        self.assertNotIn("Merged into main", self.step())

    def test_on_hold(self) -> None:
        self.finished(1, PICTURE)
        for held in ({"title": "ON HOLD, do not merge: x"}, {"title": "x", "labels": [{"name": "On hold"}]}):
            self.github.pulls[1].update(held)
            self.assertIn(NOTHING, self.step())
        self.github.pulls[1]["labels"] = []
        self.step()
        self.github.pulls[1]["title"] = "Don't merge yet"
        self.step()
        self.assertEqual(self.github.merges(), 0)

    def test_slices_of_one_big_change_dont_share_a_batch(self) -> None:
        for n in (1, 2):
            self.finished(n, {f"web/public/big{n}.png": "x\n" * 300})
        self.assertIn("with #1.", self.step())


class Subjects(World):
    def kind(self, files: dict[str, str]) -> str:
        commit = self.save("t", files)
        self.site.refresh(commit)
        base = self.site.base
        found, lines = pc.touched(self.root, base, commit)
        unsure = cant_tell(self.root, base, commit)
        return cg.route(pc.Piece(1, "", "t", commit, found, lines,
                                 pc.words_in(self.root, base, commit, RULES["points_off"]["risky"]["words"]), 0,
                                 letters=len(pc.changed_lines(self.root, base, commit)),
                                 needs_person=(unsure,) if unsure else ()), RULES)[0]

    def test_code_never_goes_by_its_score(self) -> None:
        for text in ("const a = 1\n", 'const k = process["env"].KEY\n', "/*\x0c*/ const k = process.env.KEY\n",
                     "/*\u2028*/ const k = process.env.KEY\n", 'db.query("alter policy p on x.y using (true)")\n',
                     "++ process.env.KEY\n", "const x='" + "a" * 60000 + "'\n"):
            with self.subTest(text[:40]):
                self.assertNotEqual(self.kind({"web/lib/x.ts": text}), cg.LIVE)
        for text in ('const k = process["env"].KEY\n', "/*\u2028*/ process.env.KEY\n", "++ process.env.KEY\n",
                     'db.query("create or replace function horsegpt.can_see()")\n'):
            with self.subTest(text[:40]):
                self.assertEqual(self.kind({"web/lib/x.ts": text}), cg.ALONE)

    def test_only_words_on_a_listed_screen_change(self) -> None:
        old, new = "<p>Pick a day, then go.</p>\n{mine && <b>Yours</b>}\n", "<p>Choose a day, then go.</p>\n"
        listed, other = SCREENS[0], "web/app/(app)/horses/page.tsx"
        self.save("main", {listed: old, other: old}, new=False)
        git(self.root, "fetch", "-q")
        rest = old.split("\n", 1)[1]
        self.assertEqual(self.kind({listed: new + rest}), cg.LIVE)
        self.assertNotEqual(self.kind({other: new + rest}), cg.LIVE)
        self.assertNotEqual(self.kind({listed: new + rest.replace("mine", "true")}), cg.LIVE)


class RealRepository(unittest.TestCase):
    """Reads commits from this repository's own history, so it needs main fetched in full."""

    def test_a_real_record_is_read_only_after_the_gate_was_seen(self) -> None:
        merge = git(REAL, "rev-parse", f"{REAL_MERGE}^{{commit}}").strip()
        given = (REAL, f"{merge}^1", f"{merge}^2", "claude/project-thread-7u8qjd")
        with mock.patch.dict("os.environ", {"GITHUB_JOB": ""}):
            before, after = (pc.papers_missing(*given, gate_seen=seen) for seen in (False, True))
        # Only the "this job" answers count here: pictures and links also need GitHub, which a test may not reach.
        refused = "proof must be a GitHub job link of this repository"
        self.assertEqual([len([x for x in told if refused in x]) for told in (before, after)], [7, 0])


if __name__ == "__main__":
    unittest.main()
