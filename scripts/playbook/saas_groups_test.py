"""Can a check be left out without anybody signing for it? Run by the gate, here and in every new app."""

import copy
import sys
import unittest
from unittest import mock

import saas_checks as sc
import saas_groups as sg
from common import ROOT, load_yaml
from saas_test_base import ME, Harness

LIST = load_yaml(sc.REGISTRY)
KIT, SETUP = sg.load()
GROUPED = [i for g in KIT["groups"].values() for i in g["checks"]]
FIRST = next(iter(KIT["groups"]))
IN_FIRST = KIT["groups"][FIRST]["checks"]


def answered(answer, group: str = FIRST) -> dict:
    return {**SETUP, "answers": {**SETUP["answers"], group: answer}}


def ids(registry: dict) -> set[str]:
    return {c["id"] for c in registry["checks"]}


class Asked(unittest.TestCase):
    def test_the_files_here_agree(self) -> None:
        self.assertEqual(sg.sorting_problems(LIST, KIT, SETUP), [])

    def test_every_new_kind_of_proof_belongs_to_a_check(self) -> None:
        self.assertEqual(set(KIT["proof"]) - ids(LIST), set())

    def test_every_place_a_check_covers_is_really_there(self) -> None:
        """A folder that was moved or misspelled would let a change to it be called untouched."""
        files = sc.tracked()
        gone = [f"{c['id']}: {place}" for c in LIST["checks"] for place in c.get("covers") or []
                if not any(f == place or (place.endswith("/") and f.startswith(place)) for f in files)]
        self.assertEqual(gone, [])

    def test_yes_asks_and_no_or_undecided_leave_out(self) -> None:
        self.assertLessEqual(set(IN_FIRST), ids(sg.asked(LIST, KIT, answered(True))))
        for off in (False, "undecided"):
            self.assertFalse(set(IN_FIRST) & ids(sg.asked(LIST, KIT, answered(off))))

    def test_anything_missing_or_odd_means_it_is_asked(self) -> None:
        for setup in ({}, {"answers": None}, answered(None), answered("later"), answered("No")):
            self.assertLessEqual(set(IN_FIRST), ids(sg.asked(LIST, KIT, setup)), setup)
        self.assertEqual(ids(sg.asked(LIST, {}, SETUP)), ids(LIST))

    def test_checks_for_every_app_and_steps_have_no_off_switch(self) -> None:
        nothing = {**SETUP, "answers": dict.fromkeys(KIT["groups"], False)}
        self.assertEqual(ids(sg.asked(LIST, KIT, nothing)), ids(LIST) - set(GROUPED))
        self.assertFalse([i for i in GROUPED if i.startswith("STEP")])

    def test_an_unanswered_question_is_a_problem(self) -> None:
        self.assertIn("needs yes, no or undecided", sg.sorting_problems(LIST, KIT, answered(None))[0])
        self.assertIn("is not a question", sg.sorting_problems(LIST, KIT, answered(True, "NOPE"))[0])

    def test_pictures_only_where_screens_can_be_found(self) -> None:
        for folders, fine in ((["web/"], True), (["web/app/", "web/src/"], True), (["app/"], False), ([], False),
                              (["web/", "mobile/"], False), (["website/"], False)):
            said = " ".join(sg.sorting_problems(LIST, KIT, {**SETUP, "pictures": True, "app_folders": folders}))
            self.assertEqual("pictures can only be yes" not in said, fine, folders)
            off = sg.sorting_problems(LIST, KIT, {**SETUP, "pictures": False, "app_folders": folders})
            self.assertEqual(off, [], folders)

    def test_half_proven_checks_are_named_until_they_are_proven(self) -> None:
        self.assertEqual({line.split(" ")[0] for line in sg.partly(LIST, KIT)}, {"SAAS-223", "SAAS-228"} & ids(LIST))
        done = {"checks": [{**c, "state": "proven"} for c in LIST["checks"]]}
        self.assertEqual(sg.partly(done, KIT), [])

    def test_a_check_sorted_twice_or_made_up(self) -> None:
        for bad, why in ((GROUPED[-1], "sorted twice"), ("SAAS-999", "not a check")):
            kit = copy.deepcopy(KIT)
            kit["groups"][FIRST]["checks"].append(bad)
            self.assertIn(why, " ".join(sg.sorting_problems(LIST, kit, SETUP)))


class Loosened(unittest.TestCase):
    """The old side has every question answered yes, so each way out must show."""

    def setUp(self) -> None:
        self.old = {**SETUP, "answers": dict.fromkeys(KIT["groups"], True), "pictures": True}

    def cuts(self, kit: dict = KIT, registry: dict = LIST, **change) -> dict[str, str]:
        return sg.setup_cuts((LIST, KIT, self.old), (registry, kit, {**self.old, **change}))

    def test_no_change_needs_no_signature(self) -> None:
        self.assertEqual(self.cuts(), {})

    def test_answering_no_or_undecided_later(self) -> None:
        for off in (False, "undecided"):
            self.assertEqual(set(self.cuts(answers={**self.old["answers"], FIRST: off})), set(IN_FIRST))

    def test_moving_a_check_into_a_group_that_is_off(self) -> None:
        moved = next(c["id"] for c in LIST["checks"] if c["id"] not in GROUPED)
        kit = {**KIT, "groups": {**KIT["groups"], "NEW": {"ask": "?", "checks": [moved]}}}
        self.assertEqual(set(self.cuts(kit, answers={**self.old["answers"], "NEW": False})), {moved})

    def test_moving_a_check_where_a_new_app_would_lose_it(self) -> None:
        """This app still answers it, so only a signature can stop it."""
        moved = next(c["id"] for c in LIST["checks"] if c["id"] not in GROUPED and c["id"] not in (KIT["own"] or []))
        own = {**KIT, "own": [*KIT["own"], moved]}
        first = KIT["groups"][FIRST]
        on = {**KIT, "groups": {**KIT["groups"], FIRST: {**first, "checks": [*first["checks"], moved]}}}
        for kit in (own, on):
            self.assertIn("another app may no longer be asked", self.cuts(kit)[moved])
            self.assertEqual(set(self.cuts(kit)), {moved})

    def test_a_check_taken_off_the_list(self) -> None:
        less = {**LIST, "checks": LIST["checks"][1:]}
        self.assertEqual(set(self.cuts(registry=less)), {LIST["checks"][0]["id"]})

    def test_the_other_settings(self) -> None:
        self.assertEqual(set(self.cuts(pictures=False)), {"pictures"})
        self.assertEqual(set(self.cuts(certificates_held=["SOC 2"])), {"certificates_held"})
        self.assertEqual(set(self.cuts(app_folders=["nowhere/"])), {"app_folders"})

    def test_taking_the_files_away_asks_everything(self) -> None:
        old = {**self.old, "answers": dict.fromkeys(KIT["groups"], False)}
        self.assertEqual(ids(sg.asked(LIST, {}, {})), ids(LIST))
        self.assertEqual(set(sg.setup_cuts((LIST, KIT, old), (LIST, {}, {}))),
                         {"app_folders", *(cid for kind in sg.WORDS for cid in KIT.get(kind) or {})})

    def test_asking_for_less_in_the_words(self) -> None:
        cid = next(iter(KIT["proof"]))
        for kind in (w for w in sg.WORDS if KIT.get(w)):  # a new app's names are in its list already
            some = next(iter(KIT[kind]))
            less = {k: v for k, v in KIT[kind].items() if k != some}
            for words in ({**KIT[kind], some: "A quick look."}, less):
                cuts = self.cuts({**KIT, kind: words})
                self.assertEqual((set(cuts), kind in cuts[some]), ({some}, True), kind)
        both = self.cuts({**KIT, "means": {**KIT["means"], cid: "x"}, "proof": {**KIT["proof"], cid: "x"}})
        self.assertIn("means, proof", both[cid])

    def test_another_name_or_question(self) -> None:
        first, *rest = LIST["checks"]
        self.assertEqual(set(self.cuts(registry={**LIST, "checks": [{**first, "name": "Tidy"}, *rest]})), {first["id"]})
        asks = {**KIT["groups"], FIRST: {**KIT["groups"][FIRST], "ask": "Only on Sundays?"}}
        self.assertEqual(set(self.cuts({**KIT, "groups": asks})), {FIRST})

    def test_words_for_a_new_check_are_free(self) -> None:
        self.assertEqual(self.cuts({**KIT, "means": {**KIT["means"], "NEW-001": "Something"}}), {})


class InTheGate(Harness):
    """The same, through git, as the gate does it."""

    def setUp(self) -> None:
        super().setUp()
        patch = mock.patch.object(sg, "ROOT", self.root)
        patch.start()
        self.addCleanup(patch.stop)
        self.git("checkout", "-q", "main")
        for name in (sg.LIST, sg.KIT, sg.SETUP):
            self.commit(f"{sg.FOLDER}/{name}", (ROOT / sg.FOLDER / name).read_text())
        self.commit(f"{sg.FOLDER}/{sg.SETUP}", self.setup_text(True))
        for name, value in (("all_screens", {"/"}), ("unread_screens", [])):  # they read the real app, not this copy
            patch = mock.patch.object(sg, name, return_value=value)
            setattr(self, name, patch.start())
            self.addCleanup(patch.stop)
        self.git("checkout", "-qb", "later")

    def setup_text(self, answer) -> str:
        return sc.yaml.safe_dump({**SETUP, "pictures": True, "app_folders": ["web/"],
                                  "answers": dict.fromkeys(KIT["groups"], answer)})

    def test_the_branch_is_compared_with_main(self) -> None:
        self.assertEqual(sg.branch_problems("main"), ([], {}))
        self.commit(f"{sg.FOLDER}/{sg.SETUP}", self.setup_text(False))
        wrong, cuts = sg.branch_problems("main")
        self.assertEqual((wrong, set(cuts)), ([], set(GROUPED)))
        self.assertEqual(len(sc.unsigned(cuts, set())), len(GROUPED))
        self.assertEqual(sc.unsigned(cuts, set(GROUPED)), [])

    def test_pictures_on_and_no_screen_anywhere(self) -> None:
        self.all_screens.return_value = set()
        self.assertIn("there are no screens in web/app/", sg.branch_problems("main")[0][0])

    def test_pictures_on_and_a_page_nothing_can_follow(self) -> None:
        self.unread_screens.return_value = ["web/app/page.mdx"]
        self.assertIn("web/app/page.mdx: pictures is yes", sg.branch_problems("main")[0][0])
        self.commit(f"{sg.FOLDER}/{sg.SETUP}", sc.yaml.safe_dump({**SETUP, "pictures": False}))
        self.assertEqual(sg.branch_problems("main")[0], [])

    def test_a_check_that_is_not_asked_needs_no_answer(self) -> None:
        self.git("checkout", "-q", "work")
        answers = self.answers()
        for cid in IN_FIRST:
            del answers[cid]
        record = self.record(answers)
        asked = {**SETUP, "answers": dict.fromkeys(KIT["groups"], True)}
        self.assertEqual(len(sc.problems(sg.asked(LIST, KIT, asked), record, "main", self.get)), len(IN_FIRST))
        asked["answers"][FIRST] = False
        self.assertEqual(sc.problems(sg.asked(LIST, KIT, asked), record, "main", self.get), [])


class TheUsualTricks(Harness):
    """A short set of attacks that holds for any app's list. saas_checks_test.py has the full set for this one."""

    def test_honest_passes_and_silence_does_not(self) -> None:
        self.assertEqual(self.found(self.answers()), [])
        self.assertEqual(len(self.found({})), len([c for c in LIST["checks"] if c["enforced"] != sc.AFTER]))

    def test_proof_from_a_job_that_failed(self) -> None:
        self.job = {"conclusion": "failure"}
        self.assertIn("did not pass", " ".join(self.found(self.answers())))

    def test_code_changed_after_the_answers(self) -> None:
        self.commit("a.txt", "3")
        self.assertIn("code changed", " ".join(self.found(self.answers())))

    def test_the_builder_reviews_their_own_work(self) -> None:
        found = sc.problems(LIST, self.record(self.answers(), reviewed=ME), "main", self.get)
        self.assertIn("can't review their own work", " ".join(found))

    def test_the_checks_changed_together_with_the_app(self) -> None:
        self.assertIn("own pull request", sc.rule_problem({"scripts/playbook/x.py", "a.txt"}, LIST, set()))


if __name__ == "__main__":
    unittest.main(argv=sys.argv[:1])
