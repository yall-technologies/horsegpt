"""Turn a BarrelEntryPro pull file into add-only INSERT SQL for yalls-backend.

Usage: python load.py pull.json > inserts.sql. Rows already loaded are skipped (on conflict do nothing).
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import sqllit

CLASS_COLS = ["event_id", "class_id", "class_name", "class_type", "entry_fee", "added_money",
              "producer_retain_pct", "num_divisions", "places_paid", "place_splits",
              "division_splits", "time_splits", "sort_order", "source_url", "pulled_at"]
EVENT_COLS = ["event_id", "venue", "street_address", "date_text", "gates_open", "start_time", "about", "flyer_url",
              "source_url", "pulled_at"]
RUN_COLS = ["entry_id", "event_id", "event_name", "venue", "city", "state", "event_date",
            "event_status", "class_id", "class_name", "draw_position", "back_number", "is_walk_up",
            "rider_name", "horse_name", "rider_site_id", "horse_site_id", "raw_time",
            "penalty_secs", "final_time", "source_url", "pulled_at"]


def lit(value):
    """Shared safe SQL literal (pipeline/sqllit.py)."""
    return sqllit.lit(value)


def class_rows(event, pulled_at):
    for c in event["classes"]:
        yield [event["event_id"], c["id"], (c.get("name") or "").strip(), c.get("type"),
               c.get("entry_fee"), c.get("added_money"), c.get("producer_retain_pct"),
               c.get("num_divisions"), c.get("places_paid"), c.get("place_splits"),
               c.get("division_splits"), c.get("time_splits"), c.get("sort_order"),
               event["source_url"], pulled_at]


def run_rows(event, pulled_at):
    meta = event["event"]
    names = {c["id"]: (c.get("name") or "").strip() for c in event["classes"]}
    runs = {r["entry_id"]: r for r in event["runs"]}
    for e in event["entries"]:
        person, horse, run = e.get("profiles") or {}, e.get("horses") or {}, runs.get(e["id"], {})
        rider = " ".join(filter(None, [person.get("first_name"), person.get("last_name")]))
        yield [e["id"], event["event_id"], (meta.get("name") or "").strip(), meta.get("venue"),
               meta.get("city"), meta.get("state"), meta.get("date"), meta.get("status"),
               e.get("class_id"), names.get(e.get("class_id")), e.get("draw_position"),
               e.get("back_number"), e.get("is_walk_up"),
               rider or e.get("walk_up_rider_name"), horse.get("name") or e.get("walk_up_horse_name"),
               e.get("rider_id"), e.get("horse_id"), run.get("raw_time"), run.get("penalty_secs"),
               run.get("final_time"), event["source_url"], pulled_at]


def inserts(table, cols, rows, key, replace_when=None):
    """Add-only, except held rows that match replace_when: those take the new values."""
    rows = list(rows)
    if not rows:
        return ""
    fresh = ", ".join(f"{c} = excluded.{c}" for c in cols if c != key)
    clash = f"update set {fresh} where {replace_when}" if replace_when else "nothing"
    values = ",\n".join("(" + ", ".join(lit(v) for v in row) + ")" for row in rows)
    return (f"insert into {table} ({', '.join(cols)}) values\n{values}\n"
            f"on conflict ({key}) do {clash};\n")


def main(path):
    data = json.load(open(path, encoding="utf-8"))
    at = data["pulled_at"]
    # Rows are add-only, so a show loaded before it is over would keep its empty times for good.
    events = [ev for ev in data["events"] if ev["event"].get("status") == "complete"]
    print(inserts("raw.barrelentrypro_events", EVENT_COLS,
                  ([*(ev["details"][c] for c in EVENT_COLS[:-1]), at] for ev in events), "event_id"))
    print(inserts("raw.barrelentrypro_classes", CLASS_COLS,
                  (r for ev in events for r in class_rows(ev, at)), "class_id"))
    print(inserts("raw.barrelentrypro_runs", RUN_COLS,
                  (r for ev in events for r in run_rows(ev, at)), "entry_id",
                  "raw.barrelentrypro_runs.event_name is null"))  # shows first read without their name and day


if __name__ == "__main__":
    main(sys.argv[1])
