"""No .md files anywhere in the repo (Kinnon, Dec 19, 2026: indexes, catalogs and registries are typed .ts or .yaml;
people read Google Docs and Sheets). Checks tracked files and new files git would pick up. web/AGENTS.md, which
Next.js writes on dev and build, is in .gitignore so it can never be committed."""

import subprocess
import sys

out = subprocess.run(
    ["git", "ls-files", "--cached", "--others", "--exclude-standard"], capture_output=True, text=True, check=True
).stdout.splitlines()
found = [p for p in out if p.lower().endswith((".md", ".mdx", ".markdown")) and "node_modules/" not in p]
for p in found:
    print(f"{p}: .md file (use a typed .ts/.yaml file in the repo, or a Google Doc)")
print(f"no-md: {len(found)} file(s)")
sys.exit(1 if found else 0)
