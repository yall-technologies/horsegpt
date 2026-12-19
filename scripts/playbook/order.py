"""Order law (Kinnon, Dec 19 18:06): work is refused unless it names a roadmap item that is next in order.
Reads .blueprint/roadmap/*.yaml (owned by the roadmap thread): items with id, order, parallel_group, status.
Allowed: an item that is doing; or the lowest-order item not done; or an item sharing a parallel_group with one of
those. At most 3 items doing at once. While no roadmap file exists on the branch, the rule warns and lets it pass."""

from common import ROOT, load_yaml

ROADMAP = ROOT / ".blueprint" / "roadmap"
MAX_DOING = 3


def items() -> list[dict]:
    out = []
    for f in sorted(ROADMAP.glob("*.yaml")) if ROADMAP.exists() else []:
        out += [i for i in load_yaml(f).get("items") or [] if isinstance(i, dict) and "id" in i]
    return out


def allowed() -> tuple[set[str], list[str]]:
    rows = items()
    probs = []
    doing = [i for i in rows if i.get("status") == "doing"]
    if len(doing) > MAX_DOING:
        probs.append(f"{len(doing)} roadmap items are doing at once; the rule is at most {MAX_DOING}")
    open_rows = sorted((i for i in rows if i.get("status") not in ("done",)), key=lambda i: i.get("order", 10**9))
    heads = doing + open_rows[:1]
    groups = {i.get("parallel_group") for i in heads if i.get("parallel_group")}
    ok = {i["id"] for i in heads}
    ok |= {i["id"] for i in rows if i.get("parallel_group") in groups and i.get("status") != "done"}
    return ok, probs


def order_problem(item: str | None) -> str | None:
    if not items():
        print("order: no .blueprint/roadmap yaml yet; order not enforced (warning)")
        return None
    if not item:
        return "no roadmap_item named; every PR, change file and load must name its roadmap item"
    ok, probs = allowed()
    if probs:
        return "; ".join(probs)
    if item not in {i["id"] for i in items()}:
        return f"roadmap item {item} is not on the roadmap list (add it with the roadmap-change playbook first)"
    if item not in ok:
        return f"roadmap item {item} is not next in order (allowed now: {sorted(ok)})"
    return None
