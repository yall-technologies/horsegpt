"""Write the SQL that loads the roadmap yaml into horsegpt.roadmap_items.
  roadmap_sql.py --create <file>  table, rules and every item (first change file)
  roadmap_sql.py --sync <file>    upsert of every item (one change file per roadmap change, roadmap-change playbook)
The database copy is only ever written by change files run through db-apply, so git and Supabase stay in step."""

import sys

from load import items

COLS = ("id", "kind", "parent_id", "phase", "ord", "parallel_group", "lane", "app", "title", "status", "state",
        "owner", "playbook", "steps", "evidence", "template_key")

CREATE = """-- Roadmap mirror: the one ordered list (.blueprint/roadmap/*.yaml) as a table, so the order gate,
-- proof records and Admin Studio can read it. Only change files write it (no member or admin writes).
-- The undo file removes only this table.
create table horsegpt.roadmap_items (
  id text primary key check (id ~ '^(E|S)-[0-9D](-[0-9]{2}){1,2}$'),
  kind text not null check (kind in ('epic', 'story')),
  parent_id text references horsegpt.roadmap_items (id),
  phase text not null check (phase ~ '^P[0-9D]$'),
  ord integer not null unique check (ord > 0),
  parallel_group text not null check (char_length(parallel_group) between 3 and 40),
  lane text not null check (lane in ('road', 'planning', 'rebuild', 'data', 'process')),
  app text,
  title text not null check (char_length(title) between 3 and 300),
  status text not null check (status in ('todo', 'doing', 'done', 'blocked')),
  state text not null check (state in ('live', 'delivered', 'built_not_live', 'in_progress', 'not_started',
                                       'waiting_kinnon')),
  owner text,
  playbook text,
  steps text[] not null default '{}',
  evidence text[] not null default '{}',
  template_key text,
  loaded_at timestamptz not null default now()
);
alter table horsegpt.roadmap_items owner to postgres;
alter table horsegpt.roadmap_items enable row level security;
alter table horsegpt.roadmap_items force row level security;
revoke all on horsegpt.roadmap_items from public, anon, authenticated;
grant select on horsegpt.roadmap_items to authenticated;
create policy roadmap_items_admin_read on horsegpt.roadmap_items for select to authenticated
  using (horsegpt.is_admin());
create index roadmap_items_lane_ord on horsegpt.roadmap_items (lane, ord);
"""


def lit(v) -> str:
    if v is None or v == "":
        return "null"
    if isinstance(v, int):
        return str(v)
    if isinstance(v, list):
        return "array[" + ", ".join(lit(str(x)) for x in v) + "]::text[]" if v else "'{}'::text[]"
    s = str(v)
    if not s.isascii():
        raise SystemExit(f"non-ASCII text in roadmap: {s!r}")
    return "'" + s.replace("'", "''") + "'"


def row(i: dict) -> str:
    lists = {"steps": i.get("steps") or [], "evidence": i.get("evidence") or []}
    vals = dict(i, parent_id=i.get("parent"), ord=i["order"], **lists)
    return "(" + ", ".join(lit(vals.get(c)) for c in COLS) + ")"


def upsert(rows: list[dict]) -> str:
    sets = ", ".join(f"{c} = excluded.{c}" for c in COLS if c != "id") + ", loaded_at = now()"
    # epics first so every story's parent exists
    ordered = [r for r in rows if r["kind"] == "epic"] + [r for r in rows if r["kind"] == "story"]
    body = ",\n".join(row(r) for r in ordered)
    head = f"insert into horsegpt.roadmap_items ({', '.join(COLS)}) values"
    return f"{head}\n{body}\non conflict (id) do update set {sets};\n"


def main() -> None:
    mode, path = sys.argv[1], sys.argv[2]
    sql = (CREATE if mode == "--create" else "") + upsert(items())
    with open(path, "w") as f:
        f.write(sql)
    print(f"{path}: {len(items())} items")


if __name__ == "__main__":
    main()
