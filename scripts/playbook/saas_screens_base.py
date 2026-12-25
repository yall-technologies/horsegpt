"""A tiny app and stood-in GitHub replies for the changed-screens tests. The pictures are real PNG files."""

import io
import json
import struct
import zipfile
import zlib
from unittest import mock

import yaml

import changed_screens as cs
import saas_screens as ss
from saas_proof import commit_problem
from saas_test_base import OTHER, SITE, Harness
from web_files import files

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

    # a change that is merged, and a look at the live site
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
