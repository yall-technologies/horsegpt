#!/usr/bin/env python3
"""Tries to get a screen change past saas_screens.py without its pictures, or without saying what is still blank on it.
A tiny app and stood-in GitHub replies; the pictures are real PNG files.
Usage: python3 scripts/playbook/saas_screens_test.py"""

import json
import sys
import unittest
from unittest import mock

import yaml

import saas_screens as ss
from saas_screens_base import LINK, IDS, WALLET, Screens, png


class Pictures(Screens):
    # what should pass, and what should fail
    def test_a_change_with_its_pictures_passes(self) -> None:
        self.assertEqual(self.told(self.said()), [])

    def test_a_screen_change_with_no_pictures_is_refused(self) -> None:
        self.assertIn("no pictures of them", self.told({})[0])

    def test_no_screen_changed_needs_nothing(self) -> None:
        self.git("checkout", "-qB", "work", "main")
        self.commit("web/src/used_by_nothing.ts", "2")
        self.assertEqual(self.told({}), [])

    def test_only_one_size(self) -> None:
        for size in IDS:
            self.assertIn(f"screens, {size}", self.told(self.said(**{size: None}))[0])

    def test_the_phone_job_twice(self) -> None:
        self.assertIn("not 'click-through + accessibility (laptop)'", self.told(self.said(laptop=LINK["phone"]))[0])

    def test_a_red_job(self) -> None:
        self.job = {"conclusion": "failure"}
        self.assertIn("did not pass", self.told(self.said())[0])

    def test_pictures_from_before_the_last_change(self) -> None:
        self.commit(WALLET, "changed again")
        self.assertIn("code changed after that proof", self.told(self.said())[0])

    def test_thrown_away_or_unreadable_pictures(self) -> None:
        self.artifacts[0]["expired"] = True
        self.assertIn("kept no pictures", self.told(self.said())[0])
        self.artifacts[0]["expired"] = False
        with mock.patch.object(self, "grab", return_value=b"no"):
            self.assertIn("could not show those pictures", self.told(self.said())[0])

    def test_a_screen_left_out_of_the_pictures(self) -> None:
        self.shots["laptop"] = {}
        self.assertEqual(self.told(self.said()), ["/wallet: the laptop picture was not taken"])

    def test_an_empty_wrong_size_or_fake_picture(self) -> None:
        for picture, why in ((png(412, blank=True), "empty picture"), (png(1366), "not a phone"), (b"x" * 99, "not a")):
            self.shots["phone"]["/wallet"] = (picture, [])
            self.assertIn(why, self.told(self.said())[0])

    def test_no_line_about_what_is_missing(self) -> None:
        self.assertIn("no line under missing", self.told(self.said({}))[0])
        for bad in (None, "nothing", [""]):
            self.assertIn("must list what is still blank", self.told(self.said({"/wallet": bad}))[0])

    def test_a_blank_part_nobody_mentions(self) -> None:
        self.shots["phone"]["/wallet"] = (png(412), ["No payouts yet"])
        self.assertIn("No payouts yet", self.told(self.said())[0])
        self.assertEqual(self.told(self.said({"/wallet": ["the list is empty: no payouts yet"]})), [])

    def test_ids_and_counts_may_differ_between_runs(self) -> None:
        self.shots["phone"]["/wallet"] = (png(412), ["request that failed: /api/x/9 (500)"])
        self.assertEqual(self.told(self.said({"/wallet": ["request that failed: /api/x/12 (500)"]})), [])

    # after the merge: the item stays open until the live site has been looked at
    def test_the_next_change_waits_for_live_pictures(self) -> None:
        self.merged()
        self.assertIn("work is merged, and on the live site /wallet nobody has looked", self.told({})[0])
        self.looked()
        self.assertEqual(self.told({}), [])

    def test_a_live_record_written_in_another_way_is_still_owed(self) -> None:
        for text in (json.dumps(self.said()), yaml.safe_dump(self.said()).replace("screens:", '"screens":', 1),
                     yaml.safe_dump(self.said()).replace("screens:", '"\\x73creens":', 1)):
            with self.subTest(text[:12]):
                self.git("checkout", "-qB", "work", self.sha)
                self.git("branch", "-f", "main", f"{self.sha}~1")
                self.merged(text)
                self.assertIn("unfinished: work", self.told({})[0])

    def test_a_live_look_written_before_the_merge(self) -> None:
        self.looked()
        self.merged()
        self.assertIn("unfinished: work", self.told({})[0])

    def test_a_live_look_from_an_earlier_pull_request_counts(self) -> None:
        self.merged()
        self.looked()
        self.git("branch", "-f", "main", "next")
        self.git("checkout", "-qB", "later")
        self.assertEqual(self.told({}), [])

    def test_live_pictures_that_do_not_count(self) -> None:
        for bad in ({"laptop": "a" * 64}, {"phone": "seen"}, {"kept": ""}, {"missing": None}):
            with self.subTest(bad):
                self.git("checkout", "-qB", "work", self.sha)
                self.git("branch", "-f", "main", f"{self.sha}~1")
                self.merged()
                self.looked(**bad)
                self.assertIn("unfinished: work", self.told({})[0])

    def test_a_live_look_by_nobody_or_in_another_record(self) -> None:
        self.merged()
        self.looked(by="me")
        self.assertIn("unfinished", self.told({})[0])
        self.looked(name="next.yaml")
        self.assertIn("unfinished", self.told({})[0])

    def test_a_screen_written_in_a_way_the_walk_cannot_read(self) -> None:
        self.commit("web/app/(app)/purse/page.jsx", "1")
        self.assertIn("write it as .tsx", self.told(self.said())[0])

    def test_a_screen_that_no_longer_exists_is_not_owed(self) -> None:
        self.merged()
        self.git("mv", WALLET, "web/app/(app)/purse.tsx")
        self.git("commit", "-qm", "x")
        self.assertEqual(ss.live_problems("main"), {})

    def test_a_big_file_is_read_whole_and_one_over_the_limit_is_named(self) -> None:
        for length, limit in ((61_000_000, None), (11, 10)):
            answer = mock.MagicMock()
            answer.__enter__.return_value.read.side_effect = lambda most, n=length: bytes(min(n, most))
            with mock.patch("urllib.request.OpenerDirector.open", return_value=answer), \
                    mock.patch.object(ss, "BIGGEST_FILE", limit or ss.BIGGEST_FILE):
                if limit:
                    with self.assertRaisesRegex(ValueError, "over"):
                        ss.download("x")
                else:
                    self.assertEqual(len(ss.download("x")), length)


if __name__ == "__main__":
    unittest.main(argv=sys.argv[:1])
