"""The settings list may be kept in parts; a part that nothing uses must not count."""

import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from policy_check import ENTRY, registry_text  # the folder above holds the check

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


if __name__ == "__main__":
    unittest.main()
