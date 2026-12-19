-- One UUID per real thing (horse, person, business, event, venue, product) and a lookup from every source id
-- to that UUID, so nothing exists twice (Kinnon, Dec 19 18:38 UTC). Add-only. Undo: UNDO_20261219_ident.sql
-- A thing never loses its UUID: when two turn out to be the same, one points at the other (merged_into).
-- A source id (an id the source gave, like a PRCA contestant id) belongs to exactly one thing; a second claim on
-- it goes to ident.key_conflicts for review instead of making a duplicate. Name keys (a lowercased name used as
-- a key by an old load) are kept as clues, never as proof, because two horses can share a name.

create table ident.things (
  thing_uuid uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('horse', 'person', 'business', 'event', 'place', 'product', 'producer', 'registry')),
  label text, home_table text not null, home_key text not null,
  merged_into uuid references ident.things (thing_uuid), merged_why text, merged_at timestamptz,
  created_at timestamptz not null default now(),
  unique (home_table, home_key));
create index on ident.things (kind, lower(label));
create index on ident.things (merged_into) where merged_into is not null;

-- Which tables hold one row per real thing, and where their source ids live. Admin Studio edits this list.
create table ident.home_tables (
  home_table text primary key, kind text not null, key_column text not null, label_column text,
  system text not null, sources_column text, active boolean not null default true,
  updated_by text not null default 'seed', updated_at timestamptz not null default now());

insert into ident.home_tables (home_table, kind, key_column, label_column, system, sources_column) values
  ('horsegpt_read.ent_horse', 'horse', 'slug', 'name', 'horsegpt', 'sources'),
  ('horsegpt_read.ent_person', 'person', 'slug', 'name', 'horsegpt', 'sources'),
  ('horsegpt_read.businesses', 'business', 'listing_id', 'name', 'directory', null),
  ('horsegpt_read.barrel_events', 'event', 'event_ref', 'name', 'barrel_events', null),
  ('equine_db.events', 'event', 'id', 'name', 'equine', null),
  ('records.places', 'place', 'id', null, 'records', null);

-- What each source system's ids are: real ids (unique) or name keys (clues only).
create table ident.source_systems (
  kind text not null, system text not null,
  key_type text not null check (key_type in ('id', 'name', 'not a key')), note text,
  primary key (kind, system));

insert into ident.source_systems (kind, system, key_type, note) values
  ('horse', 'horsegpt', 'id', 'merged horse list slug'), ('person', 'horsegpt', 'id', 'merged person list slug'),
  ('horse', 'equine', 'id', 'equine_db.horses id'), ('person', 'equine', 'id', 'equine_db.people id'),
  ('horse', 'allbreed', 'id', 'AllBreed pedigree id'), ('person', 'prca', 'id', 'PRCA contestant id'),
  ('horse', 'barrel', 'name', 'lowercased name key from barrel loads'), ('person', 'barrel', 'name', 'lowercased name key'),
  ('horse', 'roping', 'name', 'year + name key'), ('person', 'roping', 'id', 'roping member id'),
  ('horse', 'listed_in', 'not a key', 'list of tables'), ('person', 'listed_in', 'not a key', 'list of tables'),
  ('business', 'directory', 'id', 'listing id'), ('event', 'barrel_events', 'id', 'event ref'),
  ('event', 'equine', 'id', 'equine_db.events id'), ('place', 'records', 'id', 'records.places id');

create table ident.source_ids (
  kind text not null, system text not null, source_key text not null,
  thing_uuid uuid not null references ident.things (thing_uuid),
  key_type text not null, method text not null, score numeric not null default 1,
  created_at timestamptz not null default now(),
  primary key (kind, system, source_key, thing_uuid));
create unique index source_ids_one_thing on ident.source_ids (kind, system, source_key) where key_type = 'id';
create index on ident.source_ids (thing_uuid);

create table ident.key_conflicts (
  kind text not null, system text not null, source_key text not null,
  claimed_by uuid not null references ident.things (thing_uuid), held_by uuid references ident.things (thing_uuid),
  status text not null default 'open' check (status in ('open', 'same thing', 'different things', 'bad key')),
  found_at timestamptz not null default now(), decided_by text, decided_at timestamptz,
  primary key (kind, system, source_key, claimed_by));

-- Gives a UUID to up to p_limit rows of one home table that don't have one yet, plus their source ids.
-- Call again until it returns 0. Safe to rerun: rows that already have a UUID are left alone.
create or replace function ident.seed_things(p_home text, p_limit int default 100000) returns integer language plpgsql as $$
declare h ident.home_tables; n int; sch text := split_part(p_home, '.', 1); tbl text := split_part(p_home, '.', 2);
begin
  select * into h from ident.home_tables where home_table = p_home and active;
  if not found then raise exception 'not a home table: %', p_home; end if;
  create temp table if not exists _new (thing_uuid uuid, home_key text, src jsonb) on commit drop;
  truncate _new;
  execute format('insert into _new select gen_random_uuid(), s.%3$I::text, %5$s
                  from %1$I.%2$I s where not exists (select 1 from ident.things t where t.home_table = %6$L and t.home_key = s.%3$I::text)
                  limit %7$s',
                 sch, tbl, h.key_column, null, case when h.sources_column is null then 'null::jsonb' else format('s.%I', h.sources_column) end, p_home, p_limit);
  get diagnostics n = row_count;
  if n = 0 then return 0; end if;
  execute format('insert into ident.things (thing_uuid, kind, label, home_table, home_key)
                  select n.thing_uuid, %1$L, %2$s, %3$L, n.home_key from _new n %4$s',
                 h.kind, case when h.label_column is null then 'null' else format('s.%I', h.label_column) end, p_home,
                 case when h.label_column is null then '' else
                   format('join %I.%I s on s.%I::text = n.home_key', sch, tbl, h.key_column) end);
  insert into ident.source_ids (kind, system, source_key, thing_uuid, key_type, method)
  select h.kind, h.system, n.home_key, n.thing_uuid, 'id', 'own row' from _new n
  on conflict do nothing;
  -- Source ids listed on the row (for example {"equine": ["260100"], "allbreed": ["1846"]}).
  with keys as (
    select n.thing_uuid, e.key as system, k.value as source_key, coalesce(ss.key_type, 'name') as key_type
    from _new n cross join lateral jsonb_each(n.src) e
    cross join lateral jsonb_array_elements_text(case when jsonb_typeof(e.value) = 'array' then e.value else '[]' end) k
    left join ident.source_systems ss on ss.kind = h.kind and ss.system = e.key
    where n.src is not null and coalesce(ss.key_type, 'name') <> 'not a key'),
  ins as (
    insert into ident.source_ids (kind, system, source_key, thing_uuid, key_type, method)
    select h.kind, system, source_key, thing_uuid, key_type, 'listed on the merged row' from keys
    on conflict do nothing returning kind, system, source_key, thing_uuid)
  insert into ident.key_conflicts (kind, system, source_key, claimed_by, held_by)
  select h.kind, k.system, k.source_key, k.thing_uuid,
         (select s.thing_uuid from ident.source_ids s where s.kind = h.kind and s.system = k.system
            and s.source_key = k.source_key and s.key_type = 'id' limit 1)
  from keys k
  where k.key_type = 'id' and not exists (select 1 from ins i where i.system = k.system and i.source_key = k.source_key
                                           and i.thing_uuid = k.thing_uuid)
  on conflict do nothing;
  return n;
end $$;

-- The one current UUID for any source id (follows merges).
create or replace function ident.thing_of(p_kind text, p_system text, p_key text) returns uuid language sql stable as $$
  with recursive up as (
    select t.thing_uuid, t.merged_into, 0 as depth from ident.source_ids s join ident.things t on t.thing_uuid = s.thing_uuid
    where s.kind = p_kind and s.system = p_system and s.source_key = p_key and s.key_type = 'id'
    union all
    select t.thing_uuid, t.merged_into, up.depth + 1 from up join ident.things t on t.thing_uuid = up.merged_into where up.depth < 20)
  select thing_uuid from up where merged_into is null limit 1;
$$;

create or replace view ident.coverage as
select h.home_table, h.kind, c.reltuples::bigint as rows_estimate,
       (select count(*) from ident.things t where t.home_table = h.home_table) as things,
       (select count(*) from ident.key_conflicts k where k.kind = h.kind and k.status = 'open') as open_conflicts
from ident.home_tables h left join pg_class c on c.oid = to_regclass(h.home_table);

create trigger log_home_tables after insert or update or delete on ident.home_tables for each row execute function records.log_change();
