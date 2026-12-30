"""A tiny checkout where apps have their own manifests, with a main branch and a work branch, for the tests of the
checks that compare the two."""

import json
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import app_lists


class OwnFiles(unittest.TestCase):
    def setUp(self) -> None:
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        self.web = self.root / "web"
        self.swap(app_lists, ROOT=self.root, WEB=self.web)
        self.git("init", "-q", "-b", "main")

    def swap(self, module: object, **values: object) -> None:
        for name, value in values.items():
            patch = mock.patch.object(module, name, value)
            patch.start()
            self.addCleanup(patch.stop)

    def git(self, *words: str) -> None:
        who = ["-c", "user.name=test", "-c", "user.email=test@example.test", "-c", "commit.gpgsign=false"]
        subprocess.run(["git", *who, *words], cwd=self.root, check=True, capture_output=True)

    def write(self, file: str, text: str) -> None:
        path = self.root / file
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text)

    def app(self, name: str, **parts: object) -> None:
        self.write(f"web/{app_lists.APPS}/{name}/manifest.json", json.dumps({"id": name, **parts}))

    def commit(self) -> None:
        self.git("add", "-A")
        self.git("commit", "-q", "--allow-empty", "-m", "x")
