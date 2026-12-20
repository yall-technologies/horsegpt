-- SGP (sgpevents.net) runs as a source for one-UUID-per-horse. Add-only. Undo: UNDO_20261219_ident.sql
-- Each SGP horse id is tied to one horse UUID, in this order:
--   1. same registration number as exactly one horse we have (an exact key, so it links on its own);
--   2. ident.horse_candidates (name, rider, state, year): a clear winner at 95%+ links;
--   3. no horse with that name at all: a new horse UUID (a horse we didn't have yet);
--   4. otherwise the named candidates go to pipeline.match_candidates for review, and the id waits in ident.source_waiting.

insert into ident.source_systems (kind, system, key_type, note) values
  ('horse', 'sgp_horse', 'id', 'sgpevents.net horse id'), ('person', 'sgp_rider', 'id', 'sgpevents.net rider id'),
  ('person', 'sgp_member', 'id', 'SGP member number'), ('horse', 'reg_no', 'id', 'registration number as printed by a results site'),
  ('event', 'sgp_event', 'id', 'sgpevents.net event id')
on conflict (kind, system) do nothing;

create table ident.source_waiting (
  kind text not null, system text not null, source_key text not null, label text,
  reason text not null, checked_at timestamptz not null default now(),
  primary key (kind, system, source_key));

create or replace function ident.link_sgp_horses(p_limit int default 2000) returns jsonb language plpgsql as $$
declare n_reg int := 0; n_score int := 0; n_new int := 0; n_wait int := 0;
begin
  drop table if exists _h, _reg, _c;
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

  insert into ident.source_ids (kind, system, source_key, thing_uuid, key_type, method, score)
  select 'horse', 'sgp_horse', c.hid, c.thing_uuid, 'id', 'candidate score', c.percent
  from _c c where c.decision = 'link' and c.thing_uuid is not null
  on conflict do nothing;
  get diagnostics n_score = row_count;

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
  select 'horse', 'sgp_horse:' || c.hid, c.thing_uuid::text, least(c.percent, 0.94), 'candidate score (name, rider, state, year)', 'review'
  from _c c
  where c.decision = 'ask the person named' and c.thing_uuid is not null
    and not exists (select 1 from ident.source_ids s where s.kind = 'horse' and s.system = 'sgp_horse' and s.source_key = c.hid)
  on conflict do nothing;
  insert into ident.source_waiting (kind, system, source_key, label, reason)
  select 'horse', 'sgp_horse', h.hid, h.name, 'several horses with this name; candidates sent to review'
  from _h h where not exists (select 1 from ident.source_ids s where s.kind = 'horse' and s.system = 'sgp_horse' and s.source_key = h.hid)
  on conflict do nothing;
  get diagnostics n_wait = row_count;

  return jsonb_build_object('by_registration', n_reg, 'by_score', n_score, 'new_horses', n_new, 'waiting_review', n_wait);
end $$;
