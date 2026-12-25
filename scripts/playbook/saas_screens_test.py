#!/usr/bin/env python3
"""Tries to get a screen change past saas_screens.py without its pictures, or without saying what is still blank on it.
A tiny app and stood-in GitHub replies; the pictures are real PNG files.
Usage: python3 scripts/playbook/saas_screens_test.py"""

import io
import json
import struct
import sys
import unittest
import zipfile
import zlib
from unittest import mock

import yaml

import changed_screens as cs
import files
import saas_screens as ss
from saas_proof import commit_problem
from saas_test_base import MSG, OTHER, SITE, Harness

RUN = "7"
IDS = {"phone": "71", "laptop": "72"}
PIXELS = {"phone": 412, "laptop": 1366}
LINK = {size: f"{SITE}/actions/runs/{RUN}/job/{i}" for size, i in IDS.items()}
REAL = files.ROOT
SHA = {"phone": "a" * 64, "laptop": "b" * 64}
WALLET = "web/app/(app)/wallet/page.tsx"


def png(width: int, rows: int = 300, blank: bool = False) -> bytes:
    def part(name: bytes, body: bytes) -> bytes:
        return struct.pack(">I", len(body)) + name + body + struct.pack(">I", zlib.crc32(name + body))
    lines = (b"\0" + (b"\xff" * width if blank else i.to_bytes(2, "big") * (width // 2)) for i in range(rows))
    head = struct.pack(">IIBBBBB", width, rows, 8, 0, 0, 0, 0)
    return ss.PNG + part(b"IHDR", head) + part(b"IDAT", zlib.compress(b"".join(lines))) + part(b"IEND", b"")


class Screens(Harness):
    def setUp(self) -> None:
        super().setUp()
        web = (self.root / "web").resolve()
        for mod in (files, cs):
            for name, value in (("ROOT", web.parent), ("WEB", web)):
                if hasattr(mod, name):
                    patch = mock.patch.object(mod, name, value)
                    patch.start()
                    self.addCleanup(patch.stop)
        for cached in (cs.uses, cs.door_names):
            cached.cache_clear()
        self.git("checkout", "-q", "main")
        self.commit("web/app/layout.tsx", 'import "./all.css";')
        self.commit("web/app/all.css", "a {}")
        self.commit("web/app/(app)/horses/[id]/page.tsx", 'import { Card } from "../../../../src/card";')
        self.commit("web/src/card.tsx", "1")
        self.commit("web/src/sums.ts", "1")
        self.commit(WALLET, 'import { sum } from "../../../src/sums";')
        self.git("checkout", "-qB", "work")
        self.sha = self.commit(WALLET, "changed")
        self.shots = {size: {"/wallet": (png(PIXELS[size]), [])} for size in IDS}
        self.artifacts = [{"id": 1, "created_at": "2026-12-25", "expired": False}]
        self.job = {"conclusion": "success"}

    def get(self, url: str) -> dict:
        if "/artifacts?" in url:
            size = url.rsplit("screens-", 1)[1]
            return {"artifacts": [{**a, "id": size} for a in self.artifacts]}
        if "/jobs/" in url:
            size = next(s for s, i in IDS.items() if url.endswith(i))
            return {"run_id": RUN, "name": ss.JOBS[size], "head_sha": self.sha, **self.job}
        if url.endswith(f"/runs/{RUN}"):
            return {"event": "pull_request", "head_branch": "work", "path": ".github/workflows/web-ci.yml"}
        return super().get(url)

    def grab(self, path: str) -> bytes:
        size, out = path.split("/")[-2], io.BytesIO()
        with zipfile.ZipFile(out, "w") as z:
            for i, (screen, (picture, found)) in enumerate(self.shots[size].items()):
                z.writestr(f"{i}.png", picture)
                z.writestr(f"{i}.json", json.dumps({"screen": screen, "size": size, "scale": 1, "found": found}))
        return out.getvalue()

    def said(self, missing: dict | None = None, **more) -> dict:
        return {"screens": {**LINK, "missing": {"/wallet": []} if missing is None else missing, **more}}

    def told(self, record: dict) -> list[str]:
        changed = cs.names("main...HEAD") or set()
        return ss.screen_problems(record, changed, "main", lambda s: commit_problem(s, "main"), self.get, self.grab)

    # what should pass, and what should fail
    def test_a_change_with_its_pictures_passes(self) -> None:
        self.assertEqual(self.told(self.said()), [])

    def test_a_screen_change_with_no_pictures_is_refused(self) -> None:
        self.assertIn("no pictures of them", self.told({})[0])

    def test_no_screen_changed_needs_nothing(self) -> None:
        self.git("checkout", "-qB", "work", "main")
        self.commit("web/src/sums.ts", "2")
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

    # which screens a change touches
    def test_a_part_drawn_on_a_screen_changes_that_screen(self) -> None:
        self.assertEqual(list(cs.screens({"web/src/card.tsx"}, "main")), ["/horses/[id]"])

    def test_words_in_plain_code_change_the_screen(self) -> None:
        self.commit("web/src/sums.ts", "export const n = 2; // now with more words in it")
        self.assertEqual(cs.screens({"web/src/sums.ts"}, "main"), {})
        self.commit(WALLET, 'import { sum } from "../../../src/sums";')
        self.commit("web/src/sums.ts", 'export const note = "Nothing to pay today";')
        cs.uses.cache_clear()
        self.assertEqual(list(cs.screens({"web/src/sums.ts"}, "main")), ["/wallet"])

    def test_a_picture_file_the_front_door_and_a_moved_screen(self) -> None:
        self.commit("web/src/card.tsx", '<img src="/barn.png" />')
        self.assertEqual(list(cs.screens({"web/public/barn.png"}, "main")), ["/horses/[id]"])
        self.assertEqual(list(cs.screens({cs.FRONT_DOOR}, "main")), ["/wallet"])
        self.commit(cs.MOVED, 'export const MOVED_SCREENS = { "/purse": "/wallet" };')
        self.assertEqual(cs.screens({cs.MOVED}, "main"), {"/wallet": [cs.MOVED]})

    def test_a_frame_taken_away_and_the_not_found_screen(self) -> None:
        self.assertEqual(list(cs.screens({"web/app/(app)/layout.tsx"}, "main")), ["/wallet"])
        self.commit("web/app/not-found.tsx", "1")
        self.assertEqual(list(cs.screens({"web/app/not-found.tsx"}, "main")), [cs.NOT_FOUND])

    def test_the_apps_empty_boxes_still_look_the_way_the_pictures_find_them(self) -> None:
        ui = REAL / "web/src/core/ui"
        self.assertIn("grid justify-items-center gap-3", (ui / "empty-state.tsx").read_text())
        self.assertIn("text-center", (ui / "empty-state.tsx").read_text())
        self.assertIn('<h2 className="text-[19px]">{title}</h2>', (ui / "empty-state.tsx").read_text())
        self.assertIn('role="alert"', (ui / "error-state.tsx").read_text())

    def test_a_shared_frame_or_style_needs_one_picture(self) -> None:
        for changed in ("web/app/layout.tsx", "web/app/all.css"):
            self.assertEqual(list(cs.screens({changed}, "main")), ["/wallet"])

    def test_a_change_to_the_picture_taking_tries_every_sample(self) -> None:
        self.commit("web/tests/fixtures/screens/a.json", '{"/horses/[id]": {}}')
        self.assertEqual(cs.sample_screens({"web/tests/e2e/screens/changed.spec.ts"}), {"/horses/[id]"})
        self.assertEqual(cs.sample_screens({WALLET}), set())

    def test_through_an_apps_door_only_the_part_named(self) -> None:
        self.commit("web/src/index.ts", 'export { Card } from "./card";\nexport { Other } from "./other";')
        self.commit("web/src/other.tsx", "1")
        self.commit(WALLET, 'import { Other } from "../../../src";')
        cs.uses.cache_clear()
        self.assertEqual(list(cs.screens({"web/src/other.tsx"}, "main")), ["/wallet"])

    def test_through_a_door_in_a_form_that_names_nothing(self) -> None:
        self.commit("web/src/index.ts", 'export { Other } from "./other";')
        self.commit("web/src/other.tsx", "1")
        for form in ('import * as App from "../../../src";',
                     'dynamic(() => import("../../../src").then((m) => m.Other))'):
            self.commit(WALLET, form)
            cs.uses.cache_clear()
            cs.door_names.cache_clear()
            self.assertEqual(list(cs.screens({"web/src/other.tsx"}, "main")), ["/wallet"])

    # after the merge: the item stays open until the live site has been looked at
    def merged(self, text: str = "") -> None:
        self.commit(".blueprint/proof/mini-app/work.yaml", text or yaml.safe_dump(self.said()))
        self.git("checkout", "-q", "main")
        self.git("merge", "-q", "--no-ff", "-m", "x", "work")
        self.git("checkout", "-qB", "next")
        self.commit("a.txt", "next")

    def looked(self, name: str = "backfill-work.yaml", by: str = OTHER, **line) -> None:
        seen = {"/wallet": {**SHA, "kept": "the project's own files", "missing": [], **line}}
        record = {"live_screens": {"of": "work", "looked_by": by, "seen": seen}}
        self.commit(f".blueprint/proof/mini-app/{name}", yaml.safe_dump(record))

    def test_the_next_change_waits_for_live_pictures(self) -> None:
        self.merged()
        self.assertIn("work is merged, and on the live site /wallet nobody has looked", self.told({})[0])
        self.looked()
        self.assertEqual(self.told({}), [])

    def test_an_urgent_fix_goes_ahead_and_the_look_stays_owed(self) -> None:
        self.merged()
        steps = {"NP-5": {"status": "done", "evidence": [{"kind": "approval", "ref": MSG}]}}
        good = {"kind": "security", "approval": MSG, "why": "closes a gap that can't wait for a look"}
        self.assertEqual(self.told({"urgent": good, "steps": steps}), [])
        self.assertIn("unfinished: work", self.told({})[0])
        for bad in ("yes", {**good, "kind": "hurry"}, {**good, "why": "fast"}, {**good, "approval": "kinnon said so"}):
            self.assertIn("urgent needs kind", self.told({"urgent": bad, "steps": steps})[0])
        self.assertIn("urgent needs kind", self.told({"urgent": good})[0])

    def test_urgent_does_not_skip_its_own_pictures(self) -> None:
        steps = {"NP-5": {"status": "done", "evidence": [{"kind": "approval", "ref": MSG}]}}
        urgent = {"kind": "security", "approval": MSG, "why": "closes a gap that can't wait for a look"}
        self.assertIn("no pictures of them", self.told({"urgent": urgent, "steps": steps})[0])

    def test_words_that_many_screens_share_need_one_picture(self) -> None:
        for i in range(cs.SHARED + 1):
            self.commit(f"web/app/s{i:02}/page.tsx", 'import { note } from "../../src/sums";')
        self.commit("web/src/sums.ts", 'export const note = "Nothing to pay today";')
        cs.uses.cache_clear()
        self.assertEqual(list(cs.screens({"web/src/sums.ts"}, "main")), ["/s00"])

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

    def test_a_screen_that_no_longer_exists_is_not_owed(self) -> None:
        self.merged()
        self.git("mv", WALLET, "web/app/(app)/purse.tsx")
        self.git("commit", "-qm", "x")
        self.assertEqual(ss.live_problems("main"), [])


class Samples(unittest.TestCase):
    def test_every_sample_is_for_a_real_screen(self) -> None:
        self.assertEqual(cs.sample_screens({"web/tests/e2e/screens/changed.spec.ts"}) - cs.all_screens(), set())


if __name__ == "__main__":
    unittest.main(argv=sys.argv[:1])
