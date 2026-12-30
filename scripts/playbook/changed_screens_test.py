#!/usr/bin/env python3
"""Which screens a change touches, on a tiny app.
Usage: python3 scripts/playbook/changed_screens_test.py"""

import sys
import unittest

import changed_screens as cs
from saas_screens_base import REAL, WALLET, Screens

SUMS = "web/src/sums.ts"
MAKER = "web/scripts/apps-registry/make.mjs"
CHANGE = "web/supabase/migrations/1_a.sql"


class Touched(Screens):
    def setUp(self) -> None:
        super().setUp()
        self.commit(WALLET, 'import { sum } from "../../../src/sums";')

    def touched(self, *changed: str) -> list[str]:
        cs.uses.cache_clear()
        return list(cs.screens(set(changed), "main"))

    def test_a_part_drawn_on_a_screen_changes_that_screen(self) -> None:
        self.assertEqual(list(cs.screens({"web/src/card.tsx"}, "main")), ["/horses/[id]"])

    def test_plain_code_a_screen_uses_changes_it(self) -> None:
        for text in ('export const note = "Nothing to pay today";', 'export const pay = "Pay $20 now";',
                     '/* old */ export const pay = "Pay";', "export const n = 1;"):
            with self.subTest(text):
                self.commit(SUMS, text)
                self.assertEqual(self.touched(SUMS), ["/wallet"])

    def test_a_comment_in_plain_code_changes_nothing(self) -> None:
        self.commit(SUMS, "1\n")
        self.commit(SUMS, "1\n// a note\n/* another */")
        self.assertEqual(cs.screens({SUMS}, "HEAD~1"), {})

    def test_words_kept_in_a_list_change_the_screen(self) -> None:
        self.commit("web/src/words.json", '{"pay": "Pay"}')
        self.commit(SUMS, 'import words from "./words.json";')
        self.assertEqual(self.touched("web/src/words.json"), ["/wallet"])

    def test_a_database_function_changes_the_screens_that_ask_for_it(self) -> None:
        self.commit(SUMS, 'db.rpc("my_wallet")')
        for text in ("create or replace function horsegpt.my_wallet() returns int;",
                     "create policy p on horsegpt.my_wallet for select using (false);",
                     "alter table horsegpt.my_wallet add column b int;", 'drop table "horsegpt"."my_wallet";',
                     "alter table only horsegpt.my_wallet add column b int;", "drop function\n  horsegpt.my_wallet();",
                     "set search_path = horsegpt;\ncreate function my_wallet() returns int;",
                     "revoke all on function horsegpt.my_wallet() from anon;",
                     "revoke select on horsegpt.my_wallet from anon;", "delete from horsegpt.my_wallet;",
                     "insert into horsegpt.my_wallet values (1);", "update horsegpt.my_wallet set a = 1;"):
            with self.subTest(text):
                self.commit(CHANGE, text)
                self.assertEqual(self.touched(CHANGE), ["/wallet"])
        self.commit(CHANGE, "create function horsegpt.other() returns int;")
        self.assertEqual(self.touched(CHANGE), [])
        self.commit(CHANGE, "create function horsegpt.o() returns int as $$ delete from horsegpt.my_wallet; $$;")
        self.assertEqual(self.touched(CHANGE), [])

    def test_a_picture_file_the_front_door_and_a_moved_screen(self) -> None:
        self.commit("web/src/card.tsx", '<img src="/barn.png" />')
        self.assertEqual(list(cs.screens({"web/public/barn.png"}, "main")), ["/horses/[id]"])
        self.assertEqual(list(cs.screens({cs.FRONT_DOOR}, "main")), ["/wallet"])
        self.commit(cs.MOVED, 'export const MOVED_SCREENS = { "/purse": "/wallet" };')
        self.assertEqual(cs.screens({cs.MOVED}, "main"), {"/wallet": [cs.MOVED]})

    def test_a_change_to_an_apps_own_files_counts_for_the_lists_it_goes_into(self) -> None:
        own, menu = "web/src/apps/money/manifest.json", cs.JOINED + "menu.ts"
        office, paths = cs.JOINED + "admin-menu.ts", cs.JOINED + "admin-paths.ts"  # the admin's own lists
        self.commit(MAKER, "")  # the lists below are there already
        for made in (menu, office, paths):
            self.commit(made, "1")
        self.commit("web/src/core/i18n/es-ui.json", "{}")
        self.commit(SUMS, 'import { MENU } from "./core/registry/generated/menu";')
        self.commit("web/src/card.tsx", 'import es from "./core/i18n/es-ui.json";')
        for page, made in (("admin-office", "admin-menu"), ("admin-paths", "admin-paths")):
            self.commit(f"web/app/{page}/page.tsx", f'import {{ A }} from "../../src/core/registry/generated/{made}";')
        self.commit(own, '{"id": "money", "menu": []}')
        for text, found in (('{"id": "money", "menu": [1]}', ["/wallet"]),
                            ('{"id": "money", "menu": [], "titles": {"/a": "A"}}', ["/wallet"]),
                            ('{"id": "money", "menu": [], "adminPillars": [1]}', ["/admin-office"]),
                            ('{"id": "money", "menu": [], "admin": {}}', ["/admin-office", "/admin-paths"]),
                            ('{"id": "money", "menu": [], "open": {}}', ["/wallet"]),
                            ('{"id": "money", "menu": [], "tables": {}}', []),
                            ('{"id": "money", "menu": [], "movedScreens": {"/old": "/horses/[id]"}}',
                             ["/horses/[id]"])):
            with self.subTest(text):
                self.commit(own, text)
                cs.uses.cache_clear()
                self.assertEqual(list(cs.screens({own}, "HEAD~1")), found)
                self.commit(own, '{"id": "money", "menu": []}')
        self.assertEqual(self.touched("web/src/apps/money/es-ui.json"), ["/horses/[id]"])

    def test_every_part_an_app_may_list_is_known_here(self) -> None:
        shape = REAL / "web/scripts/apps-registry/shape.mjs"
        if not shape.exists():
            return  # a checkout from before the apps had their own files
        shape = shape.read_text()
        top = shape[shape.index("export const TOP = {"):]
        inside = top[top.index("{") + 1:top.index("};")].split(",")
        parts = {word.split(":")[0].strip() for word in inside if ":" in word}
        self.assertEqual(parts, {*cs.FEEDS, *cs.NO_SCREEN} - {"words", "es-ui"})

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

    def test_a_part_or_code_that_many_screens_share_needs_one_picture(self) -> None:
        self.commit("web/src/head.tsx", "<h1>Title</h1>")
        for i in range(cs.SHARED + 1):
            self.commit(f"web/app/s{i:02}/page.tsx",
                        'import { note } from "../../src/sums";\nimport { Head } from "../../src/head";')
        self.assertEqual(self.touched("web/src/head.tsx"), ["/s00"])
        self.commit(SUMS, 'export const note = "Nothing to pay today";')
        self.assertEqual(self.touched(SUMS), ["/s00"])


class Samples(unittest.TestCase):
    def test_every_sample_is_for_a_real_screen(self) -> None:
        self.assertEqual(cs.sample_screens({"web/tests/e2e/screens/changed.spec.ts"}) - cs.all_screens(), set())


if __name__ == "__main__":
    unittest.main(argv=sys.argv[:1])
