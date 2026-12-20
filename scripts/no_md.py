"""No .md files anywhere in the repo (Kinnon, Dec 19, 2026: indexes, catalogs and registries are typed .ts or .yaml;
people read Google Docs and Sheets). Checks tracked files and new files git would pick up. web/AGENTS.md, which
Next.js writes on dev and build, is in .gitignore so it can never be committed.
Reads guard_no_md and rule_no_md from the database rows."""

import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent / "starter"))
from policy_db import decide

out = subprocess.run(
    ["git", "ls-files", "--cached", "--others", "--exclude-standard"], capture_output=True, text=True, check=True
).stdout.splitlines()
found = [p for p in out if p.lower().endswith((".md", ".mdx", ".markdown")) and "node_modules/" not in p]
problems = [f"{p}: .md file (use a typed .ts/.yaml file in the repo, or a Google Doc)" for p in found]
print(f"no-md: {len(found)} file(s)")
sys.exit(decide("guard_no_md", "rule_no_md", problems))
