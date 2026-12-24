-- Runs a results page prints that we never saved: eBarrelRacing shows 100 rows and loads the rest on a click, and the earlier pull stopped there.
-- records.plan_new_runs() lists them, records.add_new_runs() puts them in, records.recount_names() brings the rider and horse lists up to date,
-- and records.undo_new_runs() takes back exactly what was added. This file only builds them: nothing changes until they are called.
-- Runs after 20261224_records_9_pages.sql, inside one transaction. Undo: UNDO_20261224_records_10_new_runs.sql.
set local statement_timeout = 0;

create table records.run_adds (
  run_uuid uuid primary key default gen_random_uuid(), source text not null, page_id text not null, seq integer not null,
  unsure text, planned_at timestamptz not null default now(), added_at timestamptz, unique (source, page_id, seq));
comment on column records.run_adds.unsure is 'Why this line is not added: it may be a run we hold in other words. A question, never a guess.';
create table records.name_counts (
  kind text not null check (kind in ('rider', 'horse')), name_key text not null, old jsonb, counted_at timestamptz not null default now(), primary key (kind, name_key));
comment on column records.name_counts.old is 'The line as it stood before the first recount; null when the recount added it.';
alter table records.run_adds enable row level security; alter table records.name_counts enable row level security;
revoke all on records.run_adds, records.name_counts from public, anon, authenticated;

-- A page line we could not pair is new, unless a run we also could not pair at that show has the same rider or the same horse.
create function records.plan_new_runs(p_source text) returns integer language plpgsql security definer set search_path to '' set work_mem to '256MB' as $f$
declare n integer;
begin
  delete from records.run_adds where source = p_source and added_at is null;
  with lonely as materialized (
    select h.page_id, x.k from records.held_runs h cross join lateral (values (h.rider_key), (h.horse_key)) x(k)
    where h.page_source = p_source and x.k is not null and not exists (select 1 from records.run_fixes f where f.run_uuid = h.row_uuid)
      and not exists (select 1 from records.run_adds a where a.run_uuid = h.row_uuid)),
  held as materialized (select distinct page_id from records.held_runs where page_source = p_source)
  insert into records.run_adds (source, page_id, seq, unsure)
  select w.source, w.page_id, w.seq, case when exists (select 1 from lonely l where l.page_id = w.page_id
    and l.k in (records.barrel_key(w.rider), records.barrel_key(w.horse))) then 'a run we hold at this show has the same rider or horse' end
  from raw.result_page_rows w join held using (page_id)
  where w.source = p_source and w.kind = 'run' and coalesce(records.barrel_key(w.rider), records.barrel_key(w.horse)) is not null
    and not exists (select 1 from records.run_fixes f where (f.source, f.page_id, f.seq) = (w.source, w.page_id, w.seq))
  on conflict (source, page_id, seq) do nothing;
  select count(*) into n from records.run_adds where source = p_source and added_at is null and unsure is null;
  return n;
end $f$;

create function records.add_new_runs(p_source text) returns integer language plpgsql security definer set search_path to '' set work_mem to '256MB' as $f$
declare n integer;
begin
  insert into barrel_db.results (row_uuid, source_view, source_platform, source_result_id, source_event_id, source_class_id, event_name, event_date, event_end_date,
    city, state, country, venue, sanctioning, source_url, pulled_at, class_name, division, go_round, rider_name, rider_key, rider_hometown, rider_member_id,
    rider_native_id, horse_name, horse_key, owner, place, time_sec, time_raw, payout, points, horse_points, draw_order, run_type, dup_reason)
  select a.run_uuid, e.source_view, e.source_platform, regexp_replace(e.source_result_id, '-r[0-9]+$', '') || '-n' || lpad(a.seq::text, 5, '0'), e.source_event_id, e.source_class_id, e.event_name,
    e.event_date, e.event_end_date, e.city, e.state, e.country, e.venue, e.sanctioning, e.source_url, w.pulled_at, w.class, w.division, w.go, w.rider, k.rk, w.home,
    w.member, w.member, w.horse, k.hk, w.owner, w.place, w.seconds, w.time_raw, w.money, w.points, w.horse_points, w.draw, 'run',
    -- the same rider, horse and time already stands under another site: kept, and marked as its copy
    case when exists (select 1 from barrel_db.results o where o.rider_key = k.rk and o.horse_key = k.hk and o.time_sec = w.seconds
      and o.dup_reason is null and o.source_platform <> e.source_platform) then 'xsite_rider_horse_time' end
  from records.run_adds a join raw.result_page_rows w using (source, page_id, seq)
  join (select distinct on (page_id) * from records.held_runs where page_source = p_source order by page_id, seq) e on e.page_id = a.page_id
  cross join lateral (select records.barrel_key(w.rider) rk, records.barrel_key(w.horse) hk) k
  where a.source = p_source and a.added_at is null and a.unsure is null;
  get diagnostics n = row_count;
  update records.run_adds set added_at = now() where source = p_source and added_at is null and unsure is null;
  return n;
end $f$;

-- The rider and horse lists hold counts. Every name a fix or a new run touched is counted again; no name is ever taken off the lists.
create function records.recount_names() returns integer language plpgsql security definer set search_path to '' set work_mem to '256MB' as $f$
declare n integer; m integer;
begin
  drop table if exists pg_temp.touched;
  create temp table touched on commit drop as
    select distinct x.kind, x.k from (
      select 'rider' kind, v->>'rider_key' k from records.run_fixes cross join lateral (values (old), (new)) z(v) where new ? 'rider_key'
      union all select 'horse', v->>'horse_key' from records.run_fixes cross join lateral (values (old), (new)) z(v) where new ? 'horse_key'
      union all select y.kind, y.k from records.run_fixes f join barrel_db.results r on r.row_uuid = f.run_uuid
        cross join lateral (values ('rider', r.rider_key), ('horse', r.horse_key)) y(kind, k) where f.new ? 'payout'
      union all select y.kind, y.k from records.run_adds a join barrel_db.results r on r.row_uuid = a.run_uuid
        cross join lateral (values ('rider', r.rider_key), ('horse', r.horse_key)) y(kind, k)) x where x.k is not null;
  insert into records.name_counts (kind, name_key, old)
    select t.kind, t.k, case t.kind when 'rider' then to_jsonb(p) else to_jsonb(h) end from pg_temp.touched t
    left join barrel_db.riders p on t.kind = 'rider' and p.rider_key = t.k left join barrel_db.horses h on t.kind = 'horse' and h.horse_key = t.k
    on conflict do nothing;
  insert into barrel_db.riders (rider_key, rider_name, row_uuid) select t.k, min(r.rider_name), gen_random_uuid() from pg_temp.touched t
    join barrel_db.results r on r.rider_key = t.k where t.kind = 'rider' and not exists (select 1 from barrel_db.riders p where p.rider_key = t.k) group by 1;
  insert into barrel_db.horses (horse_key, horse_name, row_uuid) select t.k, min(r.horse_name), gen_random_uuid() from pg_temp.touched t
    join barrel_db.results r on r.horse_key = t.k where t.kind = 'horse' and not exists (select 1 from barrel_db.horses h where h.horse_key = t.k) group by 1;
  update barrel_db.riders p set results = c.n, horses = c.others, sources = c.sources, usd_won = c.won, hometown = coalesce(p.hometown, c.home)
  from pg_temp.touched t cross join lateral (select count(*) n, count(distinct r.horse_key) others, count(distinct r.source_platform) sources,
      sum(r.payout) filter (where coalesce(r.payout_currency, 'USD') = 'USD') won, min(r.rider_hometown) home
    from barrel_db.results r where r.rider_key = t.k and r.dup_reason is null) c where t.kind = 'rider' and p.rider_key = t.k;
  get diagnostics n = row_count;
  update barrel_db.horses h set results = c.n, riders = c.others, sources = c.sources, usd_won = c.won, first_date = c.f, last_date = c.l
  from pg_temp.touched t cross join lateral (select count(*) n, count(distinct r.rider_key) others, count(distinct r.source_platform) sources,
      sum(r.payout) filter (where coalesce(r.payout_currency, 'USD') = 'USD') won, min(r.event_date) f, max(r.event_date) l
    from barrel_db.results r where r.horse_key = t.k and r.dup_reason is null) c where t.kind = 'horse' and h.horse_key = t.k;
  get diagnostics m = row_count; return n + m;
end $f$;

create function records.undo_new_runs(p_source text) returns integer language plpgsql security definer set search_path to '' as $f$
declare n integer;
begin
  delete from barrel_db.results r using records.run_adds a where a.source = p_source and a.added_at is not null and r.row_uuid = a.run_uuid;
  get diagnostics n = row_count;
  update records.run_adds set added_at = null where source = p_source;
  return n;
end $f$;
create function records.undo_recount() returns void language plpgsql security definer set search_path to '' as $f$
begin
  delete from barrel_db.riders p using records.name_counts c where c.kind = 'rider' and c.old is null and p.rider_key = c.name_key;
  delete from barrel_db.horses h using records.name_counts c where c.kind = 'horse' and c.old is null and h.horse_key = c.name_key;
  update barrel_db.riders p set results = o.results, horses = o.horses, sources = o.sources, usd_won = o.usd_won, hometown = o.hometown
    from records.name_counts c cross join lateral jsonb_populate_record(null::barrel_db.riders, c.old) o where c.kind = 'rider' and p.rider_key = c.name_key;
  update barrel_db.horses h set results = o.results, riders = o.riders, sources = o.sources, usd_won = o.usd_won, first_date = o.first_date, last_date = o.last_date
    from records.name_counts c cross join lateral jsonb_populate_record(null::barrel_db.horses, c.old) o where c.kind = 'horse' and h.horse_key = c.name_key;
  delete from records.name_counts;
end $f$;
revoke all on function records.plan_new_runs(text), records.add_new_runs(text), records.recount_names(), records.undo_new_runs(text), records.undo_recount()
  from public, anon, authenticated;
