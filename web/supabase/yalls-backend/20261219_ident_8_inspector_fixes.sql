-- UUID layer, part 8: fixes from the inspector's review of PR 31. Add-only; replaces five functions with the
-- same names and arguments. Undo: UNDO_20261219_ident.sql (whole layer).
-- 1) The final fill sweep only touches rows still without a UUID, and only this table (not child tables).
-- 2) Partitioned tables and backup copies are skipped (backups stay exactly as taken).
-- 3) No bare numbers: sweep size, merge-chain depth, the busy-horse cap and the review score cap are settings.
-- 4) Every temp-table drop names pg_temp, so a real table with the same name is never dropped.
-- 5) A top candidate score no longer links a horse on its own: it goes to the review list as a suggestion
--    with its percent (setting cand_score_auto_link_on stays 0 until checked pairs prove the line).
-- Note: no ident table is in a publication (supabase_realtime has no user tables, checked Dec 19), and there
-- are no partitioned tables outside realtime, so 1) and 2) change nothing already done. The 15 backup tables
-- the backfill already gave a row_uuid keep it (taking it off would be a column drop); restores from them
-- and from CSV backups name their columns.

insert into ident.settings (key, value, note) values
  ('fill_sweep_rows', '50000', 'rows the final sweep fills per call, after the page-by-page pass'),
  ('merge_max_depth', '20', 'longest merge chain thing_of follows before it stops (guards against a loop)')
on conflict (key) do nothing;
insert into records.settings (key, value, note) values
  ('cand_busy_results_cap', 100, 'results count at which a horse counts as fully busy in the candidate score'),
  ('cand_score_auto_link_on', 0, '1 lets a top candidate score link on its own; stays 0 until about 500 checked pairs prove the 95% line'),
  ('cand_review_score_cap', 0.94, 'highest score a name-based candidate may carry on the review list (stays under the 95% line)')
on conflict (key) do nothing;

update ident.tables set row_uuid_state = 'skipped', row_uuid_note = 'backup copy: kept exactly as taken'
 where is_backup and row_uuid_state = 'not started';
update ident.tables set row_uuid_state = 'skipped', row_uuid_note = 'partitioned: each partition is its own table'
 where kind = 'partitioned table' and row_uuid_state = 'not started';

create or replace function ident.add_row_uuid(p_table uuid) returns text language plpgsql as $$
declare t ident.tables; col text := ident.row_uuid_col(); wait_ms int;
begin
  select * into t from ident.tables where table_uuid = p_table for update;
  if t.kind not in ('table', 'partitioned table') or t.gone_at is not null then return 'not a live table'; end if;
  if ident.skip(t.schema_name) then return 'skipped schema'; end if;
  if t.row_uuid_state <> 'not started' then return t.row_uuid_state; end if;
  if t.kind = 'partitioned table' or t.is_backup then  -- partitions carry their own rows; backups stay as taken
    update ident.tables set row_uuid_state = 'skipped',
           row_uuid_note = case when t.is_backup then 'backup copy: kept exactly as taken' else 'partitioned: each partition is its own table' end
    where table_uuid = p_table;
    return 'skipped';
  end if;
  if exists (select 1 from pg_trigger g where g.tgrelid = to_regclass(format('%I.%I', t.schema_name, t.table_name))
               and not g.tgisinternal and (g.tgtype & 1) = 1 and (g.tgtype & 16) = 16
               and g.tgfoid::regproc::text not in (select jsonb_array_elements_text(value) from ident.settings where key = 'trigger_ok_functions')) then
    update ident.tables set row_uuid_state = 'skipped', row_uuid_note = 'has a row update trigger that would fire for every row; review first'
    where table_uuid = p_table;
    return 'skipped';
  end if;
  select (value #>> '{}')::int into wait_ms from ident.settings where key = 'lock_wait_ms';
  perform set_config('lock_timeout', wait_ms || 'ms', true);
  execute format('alter table %I.%I add column if not exists %I uuid', t.schema_name, t.table_name, col);
  execute format('alter table %I.%I alter column %I set default gen_random_uuid()', t.schema_name, t.table_name, col);
  execute format('comment on column %I.%I.%I is %L', t.schema_name, t.table_name, col,
                 'This row''s own UUID. Never changes and is never reused. Added Dec 19 2026.');
  update ident.tables set row_uuid_column = col, row_uuid_state = 'column added', updated_at = now()
  where table_uuid = p_table;
  return 'column added';
exception when lock_not_available then
  return 'busy, try later';
end $$;

create or replace function ident.fill_row_uuid(p_table uuid, p_pages int) returns integer language plpgsql as $$
declare t ident.tables; n int; last_page bigint; rel regclass; sweep int;
begin
  select * into t from ident.tables where table_uuid = p_table;
  if t.row_uuid_state not in ('column added', 'filling') then return 0; end if;
  rel := to_regclass(format('%I.%I', t.schema_name, t.table_name));
  last_page := pg_relation_size(rel) / current_setting('block_size')::int;
  if t.fill_next_page <= last_page then
    execute format('update only %1$I.%2$I set %3$I = gen_random_uuid() where ctid >= %4$L::tid and ctid < %5$L::tid and %3$I is null',
                   t.schema_name, t.table_name, t.row_uuid_column,
                   format('(%s,0)', t.fill_next_page), format('(%s,0)', t.fill_next_page + p_pages));
    get diagnostics n = row_count;
    update ident.tables set fill_next_page = fill_next_page + p_pages, row_uuid_state = 'filling', updated_at = now()
    where table_uuid = p_table;
    return greatest(n, 1);
  end if;
  select (value #>> '{}')::int into sweep from ident.settings where key = 'fill_sweep_rows';
  execute format('update only %1$I.%2$I set %3$I = gen_random_uuid() where %3$I is null and ctid = any (array(
                    select ctid from only %1$I.%2$I where %3$I is null limit %4$s))',
                 t.schema_name, t.table_name, t.row_uuid_column, sweep);
  get diagnostics n = row_count;
  update ident.tables set row_uuid_state = case when n = 0 then 'filled' else 'filling' end, updated_at = now()
  where table_uuid = p_table;
  return n;
end $$;

create or replace function ident.thing_of(p_kind text, p_system text, p_key text) returns uuid language sql stable as $$
  with recursive up as (
    select t.thing_uuid, t.merged_into, 0 as depth from ident.source_ids s join ident.things t on t.thing_uuid = s.thing_uuid
    where s.kind = p_kind and s.system = p_system and s.source_key = p_key and s.key_type = 'id'
    union all
    select t.thing_uuid, t.merged_into, up.depth + 1 from up join ident.things t on t.thing_uuid = up.merged_into 
    where up.depth < (select (value #>> '{}')::int from ident.settings where key = 'merge_max_depth'))
  select thing_uuid from up where merged_into is null limit 1;
$$;

create or replace function ident.horse_candidates(p_name text, p_rider text default null, p_town text default null,
                                                  p_state text default null, p_year int default null)
returns table (thing_uuid uuid, horse_slug text, horse_name text, foal_year int, percent numeric, evidence numeric,
               decision text, reasons jsonb)
language sql stable as $$
  with cands as (
    select h.slug, h.name, h.foal_year, h.first_year, h.last_year, h.results
    from horsegpt_read.ent_horse h where h.name_norm = ident.norm(p_name)),
  people as (
    select c.slug, hp.role, p.name_norm, ident.norm(p.city) as town, upper(p.state) as st
    from cands c join horsegpt_read.ent_horse_person hp on hp.horse_slug = c.slug
    join horsegpt_read.ent_person p on p.slug = hp.person_slug),
  clues as (
    select c.*,
      (p_year is not null and c.foal_year is not null
        and (p_year - c.foal_year < ident.setting('cand_min_age') or p_year - c.foal_year > ident.setting('cand_max_age'))) as impossible,
      case when p_rider is null then null else exists (select 1 from people x where x.slug = c.slug and x.role = 'rider'
        and x.name_norm = ident.norm(p_rider)) end as rider_hit,
      case when p_town is null then null else exists (select 1 from people x where x.slug = c.slug and x.town = ident.norm(p_town)) end as town_hit,
      case when p_state is null then null else exists (select 1 from people x where x.slug = c.slug and x.st = upper(p_state)) end as state_hit,
      case when p_year is null or c.first_year is null then null
           else p_year between c.first_year - 1 and coalesce(c.last_year, c.first_year) + 1 end as years_hit
    from cands c),
  scored as (
    select k.*,
      case when k.impossible then 0 else
        (coalesce(k.rider_hit::int, 0) * ident.setting('cand_w_rider') + coalesce(k.town_hit::int, 0) * ident.setting('cand_w_town')
         + coalesce(k.state_hit::int, 0) * ident.setting('cand_w_state') + coalesce(k.years_hit::int, 0) * ident.setting('cand_w_years')
         + least(ln(1 + coalesce(k.results, 0)) / ln(1 + ident.setting('cand_busy_results_cap')), 1)::numeric * ident.setting('cand_w_busy'))
        / nullif((case when k.rider_hit is null then 0 else ident.setting('cand_w_rider') end)
               + (case when k.town_hit is null then 0 else ident.setting('cand_w_town') end)
               + (case when k.state_hit is null then 0 else ident.setting('cand_w_state') end)
               + (case when k.years_hit is null then 0 else ident.setting('cand_w_years') end)
               + ident.setting('cand_w_busy'), 0) end as ev
    from clues k),
  pool as (
    select slug, name, foal_year, results, rider_hit, town_hit, state_hit, years_hit, impossible, ev from scored
    union all
    select null, 'none of these: a horse we don''t have yet', null, null, null, null, null, null, null, ident.setting('cand_none_weight')),
  shared as (
    select p.*, p.ev / nullif(sum(p.ev) over (), 0) as pct from pool p),
  ranked as (
    select s.*, coalesce(lead(s.pct) over (order by s.pct desc nulls last), 0) as next_pct,
           row_number() over (order by s.pct desc nulls last) as rnk from shared s)
  select t.thing_uuid, s.slug, s.name, s.foal_year, round(coalesce(s.pct, 0), 3), round(s.ev, 3),
         case when s.slug is null then 'none of these'
              when s.rnk = 1 and s.pct >= ident.setting('cand_auto_link_min')
                   and s.pct - s.next_pct >= ident.setting('cand_min_lead') then 'link'
              when s.rnk <= 3 and s.pct > 0 then 'ask the person named'
              when coalesce(s.pct, 0) = 0 then 'ruled out' else 'suggest' end,
         jsonb_strip_nulls(jsonb_build_object(
           'rider_has_ridden_this_horse', s.rider_hit, 'tied_to_town', s.town_hit, 'tied_to_state', s.state_hit,
           'year_fits_competing_years', s.years_hit, 'too_young_or_old', nullif(s.impossible, false),
           'known_results', s.results, 'horses_with_this_name', count(s.slug) over (),
           'times_checked', false))
  from ranked s
  left join ident.things t on t.home_table = 'horsegpt_read.ent_horse' and t.home_key = s.slug
  order by s.rnk;
$$;

create or replace function ident.link_sgp_horses(p_limit int default 2000) returns jsonb language plpgsql as $$
declare n_reg int := 0; n_score int := 0; n_new int := 0; n_wait int := 0;
begin
  drop table if exists pg_temp._h, pg_temp._reg, pg_temp._c;
  create temp table _h on commit drop as
  select r.horse_site_id as hid, max(r.horse_name) as name, max(upper(trim(r.registration_number))) as reg,
         mode() within group (order by r.rider_name) as rider,
         max(upper(trim(split_part(e.city_state, ',', 2)))) as st,
         max(substring(e.dates_text from '\d{4}'))::int as yr
  from raw.sgp_runs_pull r left join raw.sgp_events_pull e on e.event_id = r.event_id
  where r.horse_site_id is not null
    and not exists (select 1 from ident.source_ids s where s.kind = 'horse' and s.system = 'sgp_horse' and s.source_key = r.horse_site_id)
    and not exists (select 1 from ident.source_waiting w where w.kind = 'horse' and w.system = 'sgp_horse' and w.source_key = r.horse_site_id)
  group by r.horse_site_id limit p_limit;

  -- 1. Registration number that belongs to exactly one horse we have.
  create temp table _reg on commit drop as
  select h.hid, min(eh.id) as equine_id from _h h join equine_db.horses eh on upper(trim(eh.reg_no)) = h.reg
  where h.reg is not null and h.reg <> '' group by h.hid having count(distinct eh.id) = 1;
  insert into ident.source_ids (kind, system, source_key, thing_uuid, key_type, method)
  select 'horse', 'sgp_horse', g.hid, ident.thing_of('horse', 'equine', g.equine_id::text), 'id', 'same registration number'
  from _reg g where ident.thing_of('horse', 'equine', g.equine_id::text) is not null
  on conflict do nothing;
  get diagnostics n_reg = row_count;
  delete from _h h using ident.source_ids s where s.kind = 'horse' and s.system = 'sgp_horse' and s.source_key = h.hid;

  -- 2-4. Score every horse with that name.
  create temp table _c on commit drop as
  select h.hid, h.name, c.* from _h h cross join lateral ident.horse_candidates(h.name, h.rider, null, nullif(h.st, ''), h.yr) c;

  -- A top score is a suggestion, not a link, until checked pairs prove the line (Kinnon, Dec 19 17:58):
  -- only exact keys link on their own while cand_score_auto_link_on is 0. Suggestions keep their real percent.
  if ident.setting('cand_score_auto_link_on') = 1 then
    insert into ident.source_ids (kind, system, source_key, thing_uuid, key_type, method, score)
    select 'horse', 'sgp_horse', c.hid, c.thing_uuid, 'id', 'candidate score', c.percent
    from _c c where c.decision = 'link' and c.thing_uuid is not null
    on conflict do nothing;
    get diagnostics n_score = row_count;
  else
    insert into pipeline.match_candidates (kind, left_ref, right_ref, score, method, status)
    select 'horse', 'sgp_horse:' || c.hid, c.thing_uuid::text, c.percent, 'top candidate score (suggested until the line is proven)', 'review'
    from _c c where c.decision = 'link' and c.thing_uuid is not null
    on conflict do nothing;
    get diagnostics n_score = row_count;
  end if;

  with fresh as (
    select h.hid, h.name from _h h
    where not exists (select 1 from _c c where c.hid = h.hid and c.horse_slug is not null)
      and not exists (select 1 from ident.source_ids s where s.kind = 'horse' and s.system = 'sgp_horse' and s.source_key = h.hid)),
  made as (
    insert into ident.things (kind, label, home_table, home_key)
    select 'horse', name, 'raw.sgp_runs_pull', 'horse:' || hid from fresh
    on conflict (home_table, home_key) do nothing returning thing_uuid, home_key)
  insert into ident.source_ids (kind, system, source_key, thing_uuid, key_type, method)
  select 'horse', 'sgp_horse', substr(home_key, 7), thing_uuid, 'id', 'new horse: no horse with this name yet' from made
  on conflict do nothing;
  get diagnostics n_new = row_count;

  insert into pipeline.match_candidates (kind, left_ref, right_ref, score, method, status)
  select 'horse', 'sgp_horse:' || c.hid, c.thing_uuid::text, least(c.percent, ident.setting('cand_review_score_cap')), 'candidate score (name, rider, state, year)', 'review'
  from _c c
  where c.decision = 'ask the person named' and c.thing_uuid is not null
    and not exists (select 1 from ident.source_ids s where s.kind = 'horse' and s.system = 'sgp_horse' and s.source_key = c.hid)
  on conflict do nothing;
  insert into ident.source_waiting (kind, system, source_key, label, reason)
  select 'horse', 'sgp_horse', h.hid, h.name, 'several horses with this name; candidates sent to review'
  from _h h where not exists (select 1 from ident.source_ids s where s.kind = 'horse' and s.system = 'sgp_horse' and s.source_key = h.hid)
  on conflict do nothing;
  get diagnostics n_wait = row_count;

  return jsonb_build_object('by_registration', n_reg, 'top_score_suggested_or_linked', n_score, 'new_horses', n_new, 'waiting_review', n_wait);
end $$;

-- ident_7 functions again, with their temp-table drops pinned to pg_temp (no real table can be dropped).
create or replace function ident.seed_reg_numbers() returns jsonb language plpgsql as $$
declare n_ok int; n_conf int;
begin
  drop table if exists pg_temp._r;
  create temp table _r on commit drop as
  select ident.reg_norm(bh.reg_no) as reg, s.thing_uuid
  from barrel_db.horses bh
  join ident.source_ids s on s.kind = 'horse' and s.system = 'barrel' and s.source_key = bh.horse_key
  where ident.reg_norm(bh.reg_no) is not null;
  insert into ident.source_ids (kind, system, source_key, thing_uuid, key_type, method)
  select 'horse', 'reg_no', reg, min(thing_uuid::text)::uuid, 'id', 'registration number on barrel_db.horses'
  from _r group by reg having count(distinct thing_uuid) = 1
  on conflict do nothing;
  get diagnostics n_ok = row_count;
  insert into ident.key_conflicts (kind, system, source_key, claimed_by, held_by)
  select distinct 'horse', 'reg_no', r.reg, r.thing_uuid, null::uuid
  from _r r where r.reg in (select reg from _r group by reg having count(distinct thing_uuid) > 1)
  on conflict do nothing;
  get diagnostics n_conf = row_count;
  return jsonb_build_object('reg_numbers_linked', n_ok, 'shared_numbers_sent_to_conflicts', n_conf);
end $$;

create or replace function ident.link_sgp_by_reg() returns jsonb language plpgsql as $$
declare n_link int; n_closed int;
begin
  drop table if exists pg_temp._s;
  create temp table _s on commit drop as
  select r.horse_site_id as hid, max(r.horse_name) as name, max(ident.reg_norm(r.registration_number)) as reg
  from raw.sgp_runs_pull r
  where ident.reg_norm(r.registration_number) is not null
    and not exists (select 1 from ident.source_ids s where s.kind = 'horse' and s.system = 'sgp_horse' and s.source_key = r.horse_site_id)
  group by r.horse_site_id;
  drop table if exists pg_temp._m;
  create temp table _m on commit drop as
  select distinct x0.hid, t.thing_uuid
  from _s x0
  join ident.source_ids s on s.kind = 'horse' and s.system = 'reg_no' and s.source_key = x0.reg
  join ident.things t on t.thing_uuid = s.thing_uuid and ident.norm(t.label) = ident.norm(x0.name);
  insert into ident.source_ids (kind, system, source_key, thing_uuid, key_type, method)
  select 'horse', 'sgp_horse', m.hid, m.thing_uuid, 'id', 'same registration number and name'
  from _m m where m.hid in (select hid from _m group by hid having count(*) = 1)
  on conflict do nothing;
  get diagnostics n_link = row_count;
  update pipeline.match_candidates m
  set status = case when m.right_ref = s.thing_uuid::text then 'auto_linked' else 'rejected' end,
      reviewed_by = 'registration number', reviewed_at = now()
  from ident.source_ids s
  where s.kind = 'horse' and s.system = 'sgp_horse' and s.method = 'same registration number and name'
    and m.kind = 'horse' and m.left_ref = 'sgp_horse:' || s.source_key and m.status = 'review';
  get diagnostics n_closed = row_count;
  update ident.source_waiting w set reason = 'linked by registration number', checked_at = now()
  from ident.source_ids s
  where s.kind = 'horse' and s.system = 'sgp_horse' and s.source_key = w.source_key and w.system = 'sgp_horse'
    and w.reason <> 'linked by registration number';
  return jsonb_build_object('linked_by_registration', n_link, 'review_rows_closed', n_closed);
end $$;

-- Lock ident to the server (records_6 does the same when ident already exists; this covers a fresh rebuild).
do $$
declare r text;
begin
  revoke all on schema ident from public;
  revoke all on all tables in schema ident from public;
  revoke all on all functions in schema ident from public;
  alter default privileges in schema ident revoke execute on functions from public;
  foreach r in array array['anon', 'authenticated'] loop
    continue when not exists (select 1 from pg_roles where rolname = r);
    execute format('revoke all on schema ident from %I', r);
    execute format('revoke all on all tables in schema ident from %I', r);
    execute format('revoke all on all functions in schema ident from %I', r);
  end loop;
  if exists (select 1 from pg_roles where rolname = 'service_role') then grant usage on schema ident to service_role; end if;
end $$;
