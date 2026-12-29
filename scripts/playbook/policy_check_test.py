"""The settings list may be kept in parts; a part that nothing uses must not count."""

import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from policy_check import ENTRY, registry_text  # the folder above holds the check

from app_lists import FRONT, rules  # policy_check adds the folder that holds it

PART = 'export const PONY = {\n  pony_max: { table: S, kind: "integer" },\n};\n'
LIST = """import {{ PONY }} from "./settings-pony";

export const SETTINGS = {{
{spread}  own_max: {{ table: S, kind: "integer" }},
}};
"""


def keys(spread: str) -> set[str]:
    with tempfile.TemporaryDirectory() as tmp:
        folder = Path(tmp)
        (folder / "settings.ts").write_text(LIST.format(spread=spread))
        (folder / "settings-pony.ts").write_text(PART)
        (folder / "settings-stray.ts").write_text(PART.replace("pony", "stray"))
        return set(ENTRY.findall(registry_text("settings.ts", folder)))


class PolicyParts(unittest.TestCase):
    def test_a_part_that_is_spread_counts(self) -> None:
        self.assertEqual(keys("  ...PONY,\n"), {"own_max", "pony_max"})

    def test_a_part_that_is_only_imported_does_not_count(self) -> None:
        self.assertEqual(keys(""), {"own_max"})

    def test_a_spread_that_is_commented_out_does_not_count(self) -> None:
        self.assertEqual(keys("  // ...PONY,\n"), {"own_max"})


READ = 'export { APP_SETTINGS, SETTINGS } from "../registry/generated/policy.ts";\n'


def app_keys(front: str, **apps: str) -> set[str]:
    with tempfile.TemporaryDirectory() as tmp:
        web = Path(tmp)
        (web / FRONT["settings"][0]).parent.mkdir(parents=True)
        (web / FRONT["settings"][0]).write_text(front)
        for app, text in apps.items():
            (web / "src/apps" / app).mkdir(parents=True)
            (web / "src/apps" / app / "manifest.json").write_text(text)
        return set(rules("settings", web))


def app(*names: str) -> str:
    return json.dumps({"settings": {name: {"kind": "integer"} for name in names}})


class PolicyLists(unittest.TestCase):
    def test_every_apps_settings_count(self) -> None:
        self.assertEqual(app_keys(READ, core=app("own_max"), pony=app("pony_max")), {"own_max", "pony_max"})

    def test_lists_the_site_does_not_read_do_not_count(self) -> None:
        for front in ("", f"// {READ}", READ.replace("APP_SETTINGS, SETTINGS", "APP_SETTINGS"),
                      "export const SETTINGS = {};\n", READ.replace("generated/policy", "generated/other")):
            with self.subTest(front):
                self.assertEqual(app_keys(front, pony=app("pony_max")), set())

    def test_a_setting_listed_twice_is_refused(self) -> None:
        with self.assertRaises(ValueError):
            app_keys(READ, core=app("pony_max"), pony=app("pony_max"))
        with self.assertRaises(ValueError):
            app_keys(READ, pony='{"settings": {"pony_max": {"kind": "integer"}, "pony_max": {"kind": "text"}}}')


if __name__ == "__main__":
    unittest.main()
