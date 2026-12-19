"""Gate step "roadmap": every roadmap item is well formed, ids and orders are unique, state matches status,
stories point at a real epic, and every phase file is listed. Prints counts per phase and status."""

import re
import sys
from collections import Counter

from load import DIR, ROOT, index, items

sys.path.insert(0, str(ROOT / "scripts"))
import db_apply  # noqa: E402  (same scan the pipeline runs, so every item stays loadable)
from roadmap_sql import row  # noqa: E402

ID = {"epic": re.compile(r"^E-(\d|D)-\d{2}$"), "story": re.compile(r"^S-(\d|D)-\d{2}-\d{2}$")}
THREAD = re.compile(r"^cmsg_[0-9A-Za-z]+$")
NEED = ("id", "kind", "order", "parallel_group", "lane", "title", "status", "state")


def problems() -> list[str]:
    idx, rows, bad = index(), items(), []
    listed = set(idx["files"])
    if not isinstance(idx.get("max_active_threads"), int):
        bad.append("roadmap.yaml: max_active_threads (whole number) is missing")
    bad += [f"{p.name}: not listed in roadmap.yaml files" for p in DIR.glob("p*.yaml") if p.stem not in listed]
    ids, orders = Counter(r.get("id") for r in rows), Counter(r.get("order") for r in rows)
    epics = {r["id"] for r in rows if r.get("kind") == "epic"}
    for r in rows:
        rid = r.get("id", "?")
        bad += [f"{rid}: missing {k}" for k in NEED if k not in r]
        if r.get("kind") not in ID or not ID[r["kind"]].match(str(rid)):
            bad.append(f"{rid}: bad id for kind {r.get('kind')}")
        if ids[rid] > 1:
            bad.append(f"{rid}: id used {ids[rid]} times")
        if orders[r.get("order")] > 1:
            bad.append(f"{rid}: order {r.get('order')} used more than once")
        ok = idx["state"].get(r.get("state"))
        if r.get("status") not in (ok if isinstance(ok, list) else [ok]):
            bad.append(f"{rid}: state {r.get('state')} does not match status {r.get('status')}")
        if r.get("kind") == "epic" and r.get("status") == "doing":
            bad.append(f"{rid}: epics are never doing; only stories a live thread is on")
        if r.get("kind") == "story" and r.get("status") == "doing" and not THREAD.match(str(r.get("thread", ""))):
            bad.append(f"{rid}: a doing story needs thread: <the working thread's cmsg_ id>")
        if r.get("lane") not in idx["lanes"]:
            bad.append(f"{rid}: unknown lane {r.get('lane')}")
        try:
            db_apply.refuse_destructive(str(rid), f"select {row(dict(r))};")
        except db_apply.Refused as e:
            bad.append(f"{rid}: wording the database pipeline refuses ({e}); reword the title")
        if r.get("kind") == "story" and r.get("parent") not in epics:
            bad.append(f"{rid}: parent {r.get('parent')} is not an epic")
    return bad


def main() -> int:
    bad = problems()
    for b in bad:
        print(b)
    rows = [r for r in items() if r["kind"] == "story"]
    for phase, n in sorted(Counter(r["phase"] for r in rows).items()):
        st = Counter(r["status"] for r in rows if r["phase"] == phase)
        print(f"{phase}: {n} stories, " + ", ".join(f"{k} {v}" for k, v in sorted(st.items())))
    print(f"roadmap: {len(rows)} stories, {len(bad)} problem(s)")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
