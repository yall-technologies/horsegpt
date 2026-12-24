"""Turns the timings into plain numbers and a pass or fail against the launch target."""

from collections import Counter, defaultdict

P95_TARGET_S = 0.5
P95 = 0.95
HALF = 0.5


def at(values: list[float], share: float) -> float:
    return sorted(values)[min(len(values) - 1, int(len(values) * share))]


def report(rows: list[tuple[str, float, str]], seconds: float, entries_sent: int, entries_saved: int) -> bool:
    steps: dict[str, list[float]] = defaultdict(list)
    for step, took, _ in rows:
        steps[step].append(took)
    bad = Counter(f"{step}: {outcome}" for step, _, outcome in rows if outcome != "ok")
    print(f"{len(rows)} requests in {seconds:.0f} seconds, {len(rows) / seconds:.1f} a second")
    for step, took in steps.items():
        half, most = at(took, HALF), at(took, P95)
        speed = f"half within {half:.2f}s, 95 of 100 within {most:.2f}s, worst {max(took):.2f}s"
        print(f"  {step}: {len(took)} times, {speed}")
    for what, n in bad.most_common():
        print(f"  WENT WRONG {n} times: {what}")
    print(f"  entries accepted {entries_sent}, entries in the database {entries_saved}")
    slowest = max(at(took, P95) for took in steps.values())
    passed = not bad and entries_sent == entries_saved and slowest < P95_TARGET_S
    print(
        f"SHOW DAY LOAD: {'PASS' if passed else 'FAIL'} (target: nothing goes wrong, 95 of 100 within {P95_TARGET_S}s)"
    )
    return passed
