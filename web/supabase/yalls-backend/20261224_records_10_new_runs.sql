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

insert into records.settings (key, value, note) values
  ('new_runs_unpaired_most', 10, 'percent: when more of the runs we hold at a show than this pair with no line of its page, none of that page''s new lines go in');

-- A page line we could not pair is new, unless it may be a run we hold in other words. Then it waits, with the reason:
--   the show itself did not pair well, so nearly every line of the page would look new; or a run we also could not pair at that show has the same
--   rider, horse or time, or holds one part of the rider's name.
create function records.plan_new_runs(p_source text) returns integer language plpgsql security definer set search_path to '' set work_mem to '256MB' as $f$
declare n integer; v_most numeric := (select value from records.settings where key = 'new_runs_unpaired_most');
begin
  delete from records.run_adds where source = p_source and added_at is null;
  drop table if exists pg_temp.lonely, pg_temp.shows;
  create temp table lonely on commit drop as select h.page_id, h.rider_key rk, h.horse_key hk, h.time_sec t from records.held_runs h
    where h.page_source = p_source and not exists (select 1 from records.run_fixes f where f.run_uuid = h.row_uuid);
  create index on pg_temp.lonely (page_id);
  create temp table shows on commit drop as select h.page_id, coalesce(max(l.n), 0) * 100 > count(*) * v_most far from records.held_runs h
    left join (select page_id, count(*) n from pg_temp.lonely group by 1) l using (page_id) where h.page_source = p_source group by 1;
  analyze pg_temp.lonely; analyze pg_temp.shows;
  insert into records.run_adds (source, page_id, seq, unsure)
  select w.source, w.page_id, w.seq, case when s.far then 'too many runs we hold at this show pair with no line of its page'
    when exists (select 1 from pg_temp.lonely l where l.page_id = w.page_id and (l.rk = k.rk or l.hk = k.hk or l.t = w.seconds
      or ' ' || k.rk || ' ' like '% ' || l.rk || ' %')) then 'a run we hold at this show has the same rider, horse or time' end
  from raw.result_page_rows w join pg_temp.shows s using (page_id)
  cross join lateral (select records.barrel_key(w.rider) rk, records.barrel_key(w.horse) hk) k
  where w.source = p_source and w.kind = 'run' and coalesce(k.rk, k.hk) is not null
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
    rider_native_id, horse_name, horse_key, owner, place, time_sec, time_raw, payout, points, horse_points, draw_order, run_type)
  select a.run_uuid, e.source_view, e.source_platform, regexp_replace(e.source_result_id, '-r[0-9]+$', '') || '-n' || lpad(a.seq::text, 5, '0'), e.source_event_id, e.source_class_id, e.event_name,
    e.event_date, e.event_end_date, e.city, e.state, e.country, e.venue, e.sanctioning, e.source_url, w.pulled_at, w.class, w.division, w.go, w.rider, k.rk, w.home,
    w.member, w.member, w.horse, k.hk, w.owner, w.place, w.seconds, w.time_raw, w.money, w.points, w.horse_points, w.draw, 'run'
  from records.run_adds a join raw.result_page_rows w using (source, page_id, seq)
  join (select distinct on (page_id) * from records.held_runs where page_source = p_source order by page_id, seq) e on e.page_id = a.page_id
  cross join lateral (select records.barrel_key(w.rider) rk, records.barrel_key(w.horse) hk) k
  where a.source = p_source and a.added_at is null and a.unsure is null;
  get diagnostics n = row_count;
  update records.run_adds set added_at = now() where source = p_source and added_at is null and unsure is null;
  -- One show can stand on two pages or two sites. Ten runs alike to the rider, horse and time (or half of a small show) prove it: the later lines are
  -- kept and marked as copies. One run alike proves nothing, since a good horse runs the same time twice.
  drop table if exists pg_temp.fresh;
  create temp table fresh on commit drop as select r.row_uuid, r.source_event_id ev, r.source_platform site, r.rider_key rk, r.horse_key hk, r.time_sec t,
    count(*) over (partition by r.source_event_id) size from records.run_adds a join barrel_db.results r on r.row_uuid = a.run_uuid
    where a.source = p_source and a.added_at is not null and r.dup_reason is null and r.rider_key is not null and r.time_sec > 10 and r.time_sec < 99;
  with alike as materialized (
    select f.row_uuid, f.ev, f.size, o.source_event_id other, o.source_platform <> f.site far from pg_temp.fresh f join barrel_db.results o
      on o.rider_key = f.rk and o.time_sec = f.t and coalesce(o.horse_key, f.hk) is not distinct from coalesce(f.hk, o.horse_key)
      and o.source_event_id <> f.ev and o.dup_reason is null
      and (o.source_event_id < f.ev or not exists (select 1 from pg_temp.fresh x where x.row_uuid = o.row_uuid))),
  shows as (select ev, other from alike group by 1, 2 having count(distinct row_uuid) >= least(10, greatest(3, max(size) / 2)))
  update barrel_db.results r set dup_reason = c.why from (select a.row_uuid, case when bool_or(a.far) then 'xsite_rider_horse_time' else 'same_show_two_pages' end why
    from alike a join shows using (ev, other) group by 1) c where r.row_uuid = c.row_uuid;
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
  analyze pg_temp.touched;
  insert into records.name_counts (kind, name_key, old)
    select t.kind, t.k, case t.kind when 'rider' then to_jsonb(p) else to_jsonb(h) end from pg_temp.touched t
    left join barrel_db.riders p on t.kind = 'rider' and p.rider_key = t.k left join barrel_db.horses h on t.kind = 'horse' and h.horse_key = t.k
    on conflict do nothing;
  insert into barrel_db.riders (rider_key, rider_name, row_uuid) select t.k, min(r.rider_name), gen_random_uuid() from pg_temp.touched t
    join barrel_db.results r on r.rider_key = t.k where t.kind = 'rider' and not exists (select 1 from barrel_db.riders p where p.rider_key = t.k) group by 1;
  insert into barrel_db.horses (horse_key, horse_name, row_uuid) select t.k, min(r.horse_name), gen_random_uuid() from pg_temp.touched t
    join barrel_db.results r on r.horse_key = t.k where t.kind = 'horse' and not exists (select 1 from barrel_db.horses h where h.horse_key = t.k) group by 1;
  update barrel_db.riders p set results = c.n, horses = c.others, sources = c.sources, usd_won = c.won, hometown = coalesce(p.hometown, c.home)
  from (select t.k, count(r.row_uuid) n, count(distinct r.horse_key) others, count(distinct r.source_platform) sources,
      sum(r.payout) filter (where coalesce(r.payout_currency, 'USD') = 'USD') won, min(r.rider_hometown) home
    from pg_temp.touched t left join barrel_db.results r on r.rider_key = t.k and r.dup_reason is null where t.kind = 'rider' group by 1) c where p.rider_key = c.k;
  get diagnostics n = row_count;
  update barrel_db.horses h set results = c.n, riders = c.others, sources = c.sources, usd_won = c.won, first_date = c.f, last_date = c.l
  from (select t.k, count(r.row_uuid) n, count(distinct r.rider_key) others, count(distinct r.source_platform) sources,
      sum(r.payout) filter (where coalesce(r.payout_currency, 'USD') = 'USD') won, min(r.event_date) f, max(r.event_date) l
    from pg_temp.touched t left join barrel_db.results r on r.horse_key = t.k and r.dup_reason is null where t.kind = 'horse' group by 1) c where h.horse_key = c.k;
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
