#!/usr/bin/env python3
"""No app drops off the map unnoticed, and an app's folder alone doesn't count as its own files.
Usage: python3 scripts/blueprint/app_map_test.py"""

import json
import shutil
import subprocess
import unittest

import app_lists
import catalog_ts
from own_files_base import OwnFiles

HOME = f"web/{app_lists.APPS}"
REAL = catalog_ts.ROOT


class Map(OwnFiles):
    def setUp(self) -> None:
        super().setUp()
        self.swap(catalog_ts, WEB=self.web)
        for name in ("core", "barn", "chat"):
            self.app(name, app={"phase": "x"})
        self.commit()
        self.git("checkout", "-qB", "work")

    def gone(self) -> list[str]:
        return [line.split(":")[0] for line in catalog_ts.dropped("main")]

    def folder(self, name: str) -> None:
        shutil.rmtree(self.root / HOME / name)

    def test_nothing_gone(self) -> None:
        self.app("new", app={"phase": "x"})
        self.assertEqual(self.gone(), [])

    def test_an_app_without_its_part_or_its_folder_is_named(self) -> None:
        self.app("chat")
        self.assertEqual(self.gone(), ["chat"])
        self.folder("chat")
        self.assertEqual(self.gone(), ["chat"])
        self.commit()
        self.assertEqual(self.gone(), ["chat"])

    def test_a_new_folder_needs_its_part_too(self) -> None:
        self.app("new")
        self.write(f"{HOME}/other/database.json", "{}")
        self.assertEqual(self.gone(), ["new", "other"])

    def test_every_app_gone_at_once_is_named(self) -> None:
        for name in ("core", "barn", "chat"):
            self.folder(name)
        self.assertEqual(self.gone(), ["barn", "chat"])

    def test_one_taken_off_on_purpose(self) -> None:
        self.folder("chat")
        self.swap(catalog_ts, TAKEN_OFF={"chat": "why"})
        self.assertEqual(self.gone(), [])

    def test_an_app_main_got_since_is_not_missing_here(self) -> None:
        self.git("checkout", "-q", "main")
        self.app("later", app={"phase": "x"})
        self.commit()
        self.git("checkout", "-q", "work")
        self.assertEqual(self.gone(), [])

    def test_a_base_nobody_can_read_is_not_a_pass(self) -> None:
        self.assertEqual(len(catalog_ts.dropped("origin/nowhere")), 1)


class OnlyDatabaseParts(OwnFiles):
    """web/src/apps/<app>/database.json can be there before the apps have manifests."""

    def make(self) -> int:
        command = json.loads((REAL / "web/package.json").read_text())["scripts"]["apps"]
        return subprocess.run(["sh", "-c", command], cwd=self.web, capture_output=True, check=False).returncode

    def test_the_lists_are_made_only_once_there_is_a_manifest(self) -> None:
        self.write(f"{HOME}/barn/database.json", "{}")
        self.assertFalse(app_lists.has_apps(self.web))
        self.assertEqual(self.make(), 0)
        app_lists.make(self.web)
        self.app("barn")
        self.assertTrue(app_lists.has_apps(self.web))
        self.assertNotEqual(self.make(), 0)  # the maker is missing
        with self.assertRaises(SystemExit):
            app_lists.make(self.web)


if __name__ == "__main__":
    unittest.main()
