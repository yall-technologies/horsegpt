"""A changed screen needs its pictures. Used by saas_checks.py.
Which screens changed is worked out from the code (changed_screens.py). For each one the phone job and the laptop job
take a picture on a working test copy and note what is blank on it. This pull request's own proof record then says:
  screens:
    phone: https://github.com/yall-technologies/horsegpt/actions/runs/123/job/456
    laptop: https://github.com/yall-technologies/horsegpt/actions/runs/123/job/457
    missing:
      /wallet: ["No payouts yet", "the Pay out button isn't connected to anything"]
      /horses/[id]: []          # an empty list says, on purpose, that nothing is blank or unconnected
Refused: a changed screen with no picture, no line under missing, or a blank part the jobs saw that its line leaves out.
After the merge the item stays open until someone has looked at the live site. The next pull request to main is refused
until a record .blueprint/proof/<playbook>/backfill-<name>.yaml says, for every one of those screens:
  live_screens:
    of: <branch-slug>
    looked_by: session_...
    seen:
      /wallet: { phone: <sha256 of the picture>, laptop: <sha256>, kept: <where the pictures are>, missing: [] }
A look counts only when it was written after that merge. A security fix or a database run that Kinnon said yes to by
name can't always wait for it. Its own record then says so, the gate prints it, and the look stays owed by the next one:
  urgent: { kind: security, approval: cmsg_..., why: "what can't wait, in words that give nothing away" }
Live pictures can hold members' details, so they stay out of this public repository. The words are typed by whoever
looked: this can tell that they are there, not that they are true."""

import io
import json
import os
import re
import struct
import urllib.error
import urllib.request
import zipfile
import zlib
from pathlib import Path

import yaml

from changed_screens import NOT_FOUND, all_screens, screens
from common import APPROVAL_ID
from proof_check import git
from saas_proof import API, SESSION, TIMEOUT_SEC, job_facts

JOBS = {size: f"click-through + accessibility ({size})" for size in ("phone", "laptop")}
WIDTH = {"phone": (300, 600), "laptop": (1200, 2000)}  # in page pixels
RECORDS = ".blueprint/proof"
PNG = b"\x89PNG\r\n\x1a\n"
CHANNELS = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}
FEWEST_ROWS = 40  # an empty page is one row of colour repeated; a drawn one has hundreds of different rows
BIGGEST = 60_000_000
SHA = re.compile(r"[0-9a-f]{64}")
CHANGES = re.compile(r"[0-9a-f]{8}-[0-9a-f-]{27}|\d+")  # ids, counts and times differ between two runs
MIN_KEPT = 8
MIN_WHY = 20
URGENT = ("security", "database")


class _NoFollow(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *_args, **_kw) -> None:
        return None


def download(path: str) -> bytes:
    """An artifact's zip. GitHub answers with a short-lived link elsewhere, which must not be sent our token."""
    ask = urllib.request.Request(f"https://api.github.com/{path}", headers={
        "Authorization": f"Bearer {os.environ.get('GITHUB_TOKEN', '')}", "User-Agent": "horsegpt-saas-checks"})
    try:
        with urllib.request.build_opener(_NoFollow).open(ask, timeout=TIMEOUT_SEC) as resp:
            return resp.read(BIGGEST)
    except urllib.error.HTTPError as err:
        link = err.headers.get("Location") or ""
        if err.code not in (301, 302, 307) or not link.startswith("https://"):
            raise
    with urllib.request.urlopen(link, timeout=TIMEOUT_SEC) as resp:  # noqa: S310  (https only, checked above)
        return resp.read(BIGGEST)


def picture_problem(data: bytes, size: str, scale: float) -> str | None:
    """Is this a drawn picture of the right width? Read from the file itself, not from what was said about it."""
    if not data.startswith(PNG) or len(data) < 33:
        return "is not a picture"
    width, _, depth, kind = struct.unpack(">IIBB", data[16:26])
    low, high = WIDTH[size]
    if not low <= width / (scale or 1) <= high:
        return f"is {width / (scale or 1):.0f} wide, which is not a {size}"
    at, packed = 8, b""
    while at + 8 <= len(data):
        length, name = struct.unpack(">I4s", data[at:at + 8])
        packed += data[at + 8:at + 8 + length] if name == b"IDAT" else b""
        at += length + 12
    try:
        raw = zlib.decompress(packed)
    except zlib.error:
        return "is a damaged picture"
    stride = 1 + (width * CHANNELS.get(kind, 4) * depth + 7) // 8
    rows = {raw[i:i + stride] for i in range(0, len(raw), stride)}
    return "is an empty picture" if len(rows) < FEWEST_ROWS else None


def taken(size: str, link, on_branch, get, grab) -> tuple[dict[str, dict], str | None]:
    """The pictures one green job took: each screen's address and what was blank on it."""
    got, why = job_facts(str(link or "").strip(), get)
    if why:
        return {}, why
    if got.get("name") != JOBS[size]:
        return {}, f"that is the job '{got.get('name')}', not '{JOBS[size]}'"
    if why := on_branch(str(got.get("head_sha"))):
        return {}, why
    listed = get(f"{API}/actions/runs/{got['run_id']}/artifacts?name=screens-{size}").get("artifacts") or []
    live = sorted((a for a in listed if not a.get("expired")), key=lambda a: str(a.get("created_at")))
    if not live:
        return {}, "that job kept no pictures"
    out = {}
    with zipfile.ZipFile(io.BytesIO(grab(f"{API}/actions/artifacts/{live[-1]['id']}/zip"))) as z:
        sizes = {i.filename: i.file_size for i in z.infolist()}
        for name in (n for n in sizes if n.endswith(".json")):
            note, png = json.loads(z.read(name)), name[:-5] + ".png"
            if note.get("size") != size or not 0 < sizes.get(png, 0) < BIGGEST:
                continue
            bad = picture_problem(z.read(png), size, float(note.get("scale") or 1))
            out[str(note.get("screen"))] = {"bad": bad, "found": [str(f) for f in note.get("found") or []]}
    return out, None


def plain(text: str) -> str:
    return re.sub(r"\s+", " ", CHANGES.sub("#", text.lower())).strip()


def missing_problem(said, found: set[str]) -> str | None:
    """Does the line about one screen name every blank part that was seen on it?"""
    if not isinstance(said, list) or any(not str(s or "").strip() for s in said):
        return "missing must list what is still blank or unconnected on it, or [] when nothing is"
    heard = [plain(str(s)) for s in said]
    left = sorted(f for f in found if not any(plain(f) in h for h in heard))
    return f"looks unfinished, and its line under missing doesn't say so: {'; '.join(left)}" if left else None


def test_copy_problems(wanted: dict[str, list[str]], record: dict, on_branch, get, grab) -> list[str]:
    said = record.get("screens")
    if not isinstance(said, dict):
        return [f"this changes {len(wanted)} screens ({', '.join(wanted)}), and the record has no pictures of them"]
    out, shots = [], {}
    for size in JOBS:
        try:
            shots[size], why = taken(size, said.get(size), on_branch, get, grab)
        except (OSError, zipfile.BadZipFile, ValueError) as err:
            why = f"GitHub could not show those pictures ({err})"
        if why:
            out.append(f"screens, {size}: {why}")
    if out:
        return out
    lines = said.get("missing") if isinstance(said.get("missing"), dict) else {}
    for address in wanted:
        for size in JOBS:
            shot = shots[size].get(address)
            if bad := "was not taken" if not shot else shot["bad"]:
                out.append(f"{address}: the {size} picture {bad}")
        if address not in lines:
            out.append(f"{address}: no line under missing says what is still blank or unconnected on it")
            continue
        found = {f for size in JOBS for f in shots[size].get(address, {}).get("found", [])}
        if why := missing_problem(lines[address], found):
            out.append(f"{address}: {why}")
    return out


def _records(ref: str, key: str) -> dict[str, dict]:
    """Every proof record at a commit that has this key, by file. However the key is written: the yaml is read."""
    hits = git("grep", "-lE", key + r"|\\", ref, "--", RECORDS).stdout.split("\n")
    files = [h.split(":", 1)[1] for h in hits if h.endswith((".yaml", ".yml"))]
    read = {f: yaml.safe_load(git("show", f"{ref}:{f}").stdout) for f in files}
    return {f: r for f, r in read.items() if isinstance(r, dict) and isinstance(r.get(key), dict)}


def looked_after(look: str, record: str, base: str) -> bool:
    """Was this look written after the change was merged? One that came with the change, or before it, saw nothing."""
    if git("cat-file", "-e", f"{base}:{look}").returncode:
        return True  # this pull request brings it, and the record is on main already
    added = git("log", "--first-parent", "-m", "--diff-filter=A", "--format=%H", base, "--", look).stdout.split()
    return bool(added) and git("cat-file", "-e", f"{added[-1]}^1:{record}").returncode == 0


def live_line_problem(line) -> str | None:
    if not isinstance(line, dict):
        return "nobody has looked at it"
    shas = [str(line.get(size) or "") for size in JOBS]
    if not all(SHA.fullmatch(s) for s in shas) or len(set(shas)) != len(shas):
        return "needs a phone picture and a laptop picture, each with its own sha256"
    if len(str(line.get("kept") or "")) < MIN_KEPT:
        return "doesn't say where the pictures are kept"
    return missing_problem(line.get("missing"), set())


def live_problems(base: str) -> list[str]:
    """Screens already merged that nobody has looked at on the live site yet: that work isn't finished."""
    owed = _records(base, "screens")
    looks = _records("HEAD", "live_screens") if owed else {}
    out, still = [], all_screens() | {NOT_FOUND} if owed else set()
    for file, record in owed.items():
        name, seen = Path(file).stem, {}
        for look, said in ((f, r["live_screens"]) for f, r in looks.items()):
            real = Path(look).name.startswith("backfill-") and SESSION.fullmatch(str(said.get("looked_by") or ""))
            if real and said.get("of") == name and looked_after(look, file, base):
                seen |= said.get("seen") or {}
        for address in set(record["screens"].get("missing") or {}) & still:
            if why := live_line_problem(seen.get(address)):
                out.append(f"unfinished: {name} is merged, and on the live site {address} {why}")
    return sorted(set(out))


def urgent(record: dict) -> tuple[bool, str | None]:
    """Did Kinnon let this one go ahead of the live look? Asked for by name, with their message's id."""
    asked = record.get("urgent")
    if asked is None:
        return False, None
    said = asked if isinstance(asked, dict) else {}
    why, yes = str(said.get("why") or "").strip(), str(said.get("approval") or "")
    refs = {e.get("ref") for step in (record.get("steps") or {}).values() if isinstance(step, dict)
            for e in step.get("evidence") or [] if isinstance(e, dict) and e.get("kind") == "approval"}
    if said.get("kind") not in URGENT or len(why) < MIN_WHY or not APPROVAL_ID.fullmatch(yes) or yes not in refs:
        return False, f"urgent needs kind ({' or '.join(URGENT)}), why, and Kinnon's yes, the same id as in the approval step"
    return True, None


def screen_problems(record: dict, changed: set[str], base: str, on_branch, get, grab=download) -> list[str]:
    wanted = screens(changed, base)
    here = test_copy_problems(wanted, record, on_branch, get, grab) if wanted else []
    owed, (ahead, why) = live_problems(base), urgent(record)
    if owed and ahead:
        asked = record["urgent"]
        print(f"URGENT ({asked['kind']}, {asked['approval']}): {asked['why']}. STILL OWED BY THE NEXT CHANGE:")
        print("\n".join(owed))
        owed = []
    return here + ([why] if why else []) + owed
