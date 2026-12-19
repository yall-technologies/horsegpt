"""Order law (Kinnon, Dec 19 18:06): work is refused unless it names a roadmap item that is next in order.
Reads .blueprint/roadmap/*.yaml (owned by the roadmap thread): items with id, order, lane, parallel_group, status.
Each lane is its own queue. Allowed in a lane: an item that is doing; or the lowest-order item not done; or an item
sharing a parallel_group with one of those. At most 3 items doing at once across all lanes (the 3-session rule).
While no roadmap file exists on the branch, the rule warns and lets it pass."""

from common import ROOT, load_yaml

ROADMAP = ROOT / ".blueprint" / "roadmap"
MAX_DOING = 3
LAST = 10**9


def items() -> list[dict]:
    out = []
    for f in sorted(ROADMAP.glob("*.yaml")) if ROADMAP.exists() else []:
        out += [i for i in load_yaml(f).get("items") or [] if isinstance(i, dict) and "id" in i]
    return sorted(out, key=lambda i: i.get("order", LAST))


def allowed_in(rows: list[dict], lane: str) -> set[str]:
    mine = [i for i in rows if i.get("lane") == lane and i.get("status") != "done"]
    heads = [i for i in mine if i.get("status") == "doing"] + mine[:1]
    groups = {i.get("parallel_group") for i in heads if i.get("parallel_group")}
    return {i["id"] for i in heads} | {i["id"] for i in mine if i.get("parallel_group") in groups}


def order_problem(item: str | None, _lane: str | None = None) -> str | None:
    rows = items()
    if not rows:
        print("order: no .blueprint/roadmap yaml yet; order not enforced (warning)")
        return None
    if not item:
        return "no roadmap_item named; every PR, change file and load must name its roadmap item"
    found = next((i for i in rows if i["id"] == item), None)
    if found is None:
        return f"roadmap item {item} is not on the roadmap list (add it with the roadmap-change playbook first)"
    doing = [i["id"] for i in rows if i.get("status") == "doing"]
    if len(doing) > MAX_DOING:
        return f"{len(doing)} roadmap items are doing at once ({doing}); the rule is at most {MAX_DOING}"
    ok = allowed_in(rows, found.get("lane", ""))
    if item not in ok:
        return f"roadmap item {item} is not next in its lane {found.get('lane')} (allowed now: {sorted(ok)})"
    return None
