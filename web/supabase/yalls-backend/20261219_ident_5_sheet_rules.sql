-- Rules adopted from Kinnon's own WPRA and PRCA matching sheets (Drive "WPRA, PRCA results" folders, read Dec 19).
-- His sheets key everything on the id the source gives (PRCA contestant id, PRCA rodeo id, WPRA listing id), merge
-- people only when name AND hometown agree, flag same name in another town instead of merging, give every run a
-- natural key (rodeo + go-round + contestant) and check that no run appears twice. Add-only. Undo: UNDO_20261219_ident.sql

insert into ident.source_systems (kind, system, key_type, note) values
  ('event', 'prca_rodeo', 'id', 'PRCA rodeo number: same every year, and the key WPRA uses (prcaId) to point at the same rodeo'),
  ('event', 'wpra_listing', 'id', 'WPRA listing id, one per rodeo per season'),
  ('person', 'wpra_member', 'id', 'WPRA member number'),
  ('horse', 'aqha', 'id', 'AQHA registration number'), ('horse', 'nbha', 'id', 'NBHA horse number')
on conflict (kind, system) do nothing;

-- Every table that holds runs or results names the columns that make one run unique.
create table ident.natural_keys (
  table_name text primary key, key_columns text[] not null, note text,
  updated_by text not null default 'seed', updated_at timestamptz not null default now());

insert into ident.natural_keys (table_name, key_columns, note) values
  ('barrel_db.results', '{source_view,source_result_id}', 'one row per source result id within each source'),
  ('prca_db.runs', '{rodeo_id,go_round,contestant_id}', 'PRCA sheet run_key = rodeo_id-go_round-contestant_id'),
  ('raw.wpra_results_pull', '{source_url,rider_name,go_round}', 'WPRA results page line'),
  ('equine_db.results', '{id}', 'own id')
on conflict (table_name) do nothing;

create trigger log_natural_keys after insert or update or delete on ident.natural_keys for each row execute function records.log_change();

-- How many runs share a natural key (should be 0). Reads one table at a time: call it per table, not all at once.
create or replace function ident.duplicate_runs(p_table text) returns table (key_value text, copies bigint)
language plpgsql stable as $$
declare cols text[];
begin
  select key_columns into cols from ident.natural_keys where table_name = p_table;
  if cols is null or to_regclass(p_table) is null then return; end if;
  if exists (select 1 from unnest(cols) c where not exists (select 1 from pg_attribute a
               where a.attrelid = to_regclass(p_table) and a.attname = c and not a.attisdropped)) then return; end if;
  return query execute format('select concat_ws(''|'', %1$s)::text, count(*) from %2$s group by %1$s having count(*) > 1
                               order by 2 desc limit 1000',
                              (select string_agg(format('%I', c), ', ') from unnest(cols) c),
                              (select format('%I.%I', split_part(p_table, '.', 1), split_part(p_table, '.', 2))));
end $$;

-- Same name and same town: the sheet merges these (smallest id wins). Under the Dec 19 matching rules they go to the
-- review list as near-certain suggestions until the checked-pairs line is proven. Same name, other town: flagged only.
insert into records.settings (key, value, note) values
  ('person_same_name_town_score', 0.97, 'score for two person records with the same name and the same town (PRCA sheet rule)'),
  ('person_same_name_other_town_score', 0.30, 'score for same name in another town: a flag to look at, never a merge')
on conflict (key) do nothing;

create index if not exists match_candidates_pair on pipeline.match_candidates (kind, left_ref, right_ref);

create or replace function ident.suggest_person_pairs(p_limit int default 5000) returns integer language plpgsql as $$
declare n int;
begin
  with pairs as (
    select a.slug as a_slug, b.slug as b_slug,
           (ident.norm(a.city) = ident.norm(b.city) and upper(a.state) = upper(b.state)) as same_town
    from horsegpt_read.ent_person a
    join horsegpt_read.ent_person b on b.name_norm = a.name_norm and b.slug > a.slug
    where a.name_norm is not null and a.city is not null and b.city is not null and a.state is not null and b.state is not null),
  refs as (
    select ta.thing_uuid::text as l, tb.thing_uuid::text as r, p.same_town
    from pairs p
    join ident.things ta on ta.home_table = 'horsegpt_read.ent_person' and ta.home_key = p.a_slug
    join ident.things tb on tb.home_table = 'horsegpt_read.ent_person' and tb.home_key = p.b_slug
    where not exists (select 1 from pipeline.match_candidates m where m.kind = 'person'
                        and m.left_ref = ta.thing_uuid::text and m.right_ref = tb.thing_uuid::text)
    limit p_limit)
  insert into pipeline.match_candidates (kind, left_ref, right_ref, score, method, status)
  select 'person', l, r,
         case when same_town then ident.setting('person_same_name_town_score') else ident.setting('person_same_name_other_town_score') end,
         case when same_town then 'same name and same town (PRCA sheet rule)' else 'same name, other town (flag only)' end,
         'review'
  from refs;
  get diagnostics n = row_count;
  return n;
end $$;
