"""Run Postgres client tools, optionally through the pinned Postgres 17 image.

Self-hosted runners can have an older pg_dump than the CI Postgres service.
Set BACKUP_PG_DOCKER_IMAGE to the same pinned image the workflow starts.
"""

from __future__ import annotations

import os
import subprocess
from pathlib import Path


def run_pg(
    tool: str,
    args: list[str],
    mounts: list[Path] | None = None,
    stdin: str | None = None,
) -> subprocess.CompletedProcess[str]:
    image = (os.environ.get("BACKUP_PG_DOCKER_IMAGE") or "").strip()
    if not image:
        return subprocess.run([tool, *args], input=stdin, capture_output=True, text=True)
    cmd = ["docker", "run", "--rm", "-i", "--network", "host"]
    if os.environ.get("PGPASSWORD"):
        cmd += ["-e", "PGPASSWORD"]
    seen: set[str] = set()
    for path in mounts or []:
        folder = str(path if path.is_dir() else path.parent)
        if folder not in seen:
            cmd += ["-v", f"{folder}:{folder}"]
            seen.add(folder)
    cmd += [image, tool, *args]
    return subprocess.run(cmd, input=stdin, capture_output=True, text=True)
