"""The app's files and what they import, as scripts/deadends/files.py reads them, for the checks in this folder."""

import importlib
import sys
from pathlib import Path

sys.path.append(str(Path(__file__).resolve().parents[1] / "deadends"))
files = importlib.import_module("files")

ROOT, WEB, CODE_EXT, IMPORT = files.ROOT, files.WEB, files.CODE_EXT, files.IMPORT
app_code, read, rel, resolve = files.app_code, files.read, files.rel, files.resolve
