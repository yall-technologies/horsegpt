-- Results pages read again, column by column, and the runs we hold put right from them. eBarrelRacing: the class, the division and part of the
-- money were never saved, and a few shows have the horse saved as the rider. BBR futurities: every column stood one place off.
-- raw.result_pages and raw.result_page_rows hold what the pages print (scripts/loads/result_pages fills them). records.plan_run_fixes() pairs a
-- page row with the run we hold, only on proof, and writes the old and the new values down; records.apply_run_fixes() makes the change;
-- records.undo_run_fixes() puts the old values back. This file only builds them: no result changes until apply_run_fixes() is called.
-- Runs after 20261224_records_8_results.sql, inside one transaction. Undo: UNDO_20261224_records_9_pages.sql.
set local statement_timeout = 0;

create table raw.result_pages (
  source text not null, page_id text not null, url text not null, title text, sha256 text not null, unread jsonb not null default '[]',
  pulled_at timestamptz not null default now(), row_uuid uuid not null default gen_random_uuid() unique, primary key (source, page_id));
comment on column raw.result_pages.unread is 'Tables on the page whose headings nobody has placed yet: reported, never guessed.';
create table raw.result_page_rows (
  source text not null, page_id text not null, seq integer not null, kind text not null default 'run' check (kind in ('run', 'draw')),
  class text, race text, session text, day text, go text, division text, place text, rider text, horse text, owner text, home text, member text,
  time_raw text, seconds numeric, points numeric, horse_points numeric, money numeric, draw text,
  pulled_at timestamptz not null default now(), row_uuid uuid not null default gen_random_uuid() unique,
  primary key (source, page_id, seq), foreign key (source, page_id) references raw.result_pages (source, page_id) on delete cascade);
alter table raw.result_pages enable row level security; alter table raw.result_page_rows enable row level security;
revoke all on raw.result_pages, raw.result_page_rows from public, anon, authenticated;

alter table barrel_db.results add column division text, add column go_round text, add column horse_points numeric;

create table records.run_fixes (
  run_uuid uuid primary key, source text not null, page_id text not null, seq integer not null,
  how text not null check (how in ('same row', 'only match', 'first name only', 'horse was the rider', 'columns were off')), old jsonb not null, new jsonb not null,
  planned_at timestamptz not null default now(), applied_at timestamptz, unique (source, page_id, seq));
comment on table records.run_fixes is 'One line per run found on its own page: what proved the two are the same run, and each value that changes, before and after. Empty when the page agrees with us.';
create index on records.run_fixes (source, applied_at);
alter table records.run_fixes enable row level security;
revoke all on records.run_fixes from public, anon, authenticated;

-- The key the barrel tables file a name under (200,000 of 200,000 live names agree).
create function records.barrel_key(p_name text) returns text language sql immutable set search_path to '' as $f$
  select nullif(btrim(regexp_replace(regexp_replace(lower(p_name), '[^a-z0-9 ]', '', 'g'), ' +', ' ', 'g')), '') $f$;

create view records.held_runs with (security_invoker = true) as
  select r.*, m[1] page_source, m[2] page_id, m[3]::int seq from barrel_db.results r
  cross join lateral regexp_match(r.source_result_id, '^(ebr|bbr)-(?:[0-9]+-)?([0-9]+)-r([0-9]+)$') m where m is not null;
revoke all on records.held_runs from public, anon, authenticated;

-- Pairs each run we hold with one line of its own page and lists the change. Four proofs, strongest first; a line is used once:
--   1 the same line of the page says the same (rider and time; BBR: member number and horse)
--   2 the same line, horse and time, where we hold only the first name, or the horse stands as the rider
--   3 a line moved: rider, time and place (BBR: member number and horse) point at one line, from both sides
--   4 a line moved and we hold no time: rider and horse point at one line, from both sides
create function records.plan_run_fixes(p_source text) returns integer language plpgsql security definer set search_path to '' set work_mem to '256MB' as $f$
declare n integer; step integer;
begin
  delete from records.run_fixes where source = p_source and applied_at is null;
  drop table if exists pg_temp.held, pg_temp.page, pg_temp.pairs, pg_temp.waiting, pg_temp.free;
  create temp table held on commit drop as
    select h.*, k.rk, records.barrel_key(h.horse_name) hk, trim_scale(h.time_sec) t,
      case when p_source = 'bbr' then h.time_sec::bigint || '|' || records.barrel_key(h.rider_native_id)
        else concat_ws('|', k.rk, trim_scale(h.time_sec), 'place ' || substring(h.place from '[0-9]+')) end says
    from records.held_runs h cross join lateral (select records.barrel_key(h.rider_name) rk) k
    where h.page_source = p_source and h.page_id in (select page_id from raw.result_pages where source = p_source)
      and not exists (select 1 from records.run_fixes f where f.run_uuid = h.row_uuid);
  create temp table page on commit drop as
    select w.*, k.rk, k.hk, trim_scale(w.seconds) t,
      case when p_source = 'bbr' then coalesce(w.member, '0') || '|' || k.hk
        when k.rk is not null and w.seconds is not null then concat_ws('|', k.rk, trim_scale(w.seconds), 'place ' || substring(w.place from '[0-9]+')) end says
    from raw.result_page_rows w cross join lateral (select records.barrel_key(w.rider) rk, records.barrel_key(w.horse) hk) k
    where w.source = p_source and not exists (select 1 from records.run_fixes f where (f.source, f.page_id, f.seq) = (w.source, w.page_id, w.seq));
  create temp table pairs on commit drop as
    select * from (select h.row_uuid, h.page_id, h.seq, case
        when p_source = 'bbr' then case when h.t = coalesce(p.member::numeric, 0) and (h.says = p.says or p.hk is null and h.rider_native_id like '**%')
          and (h.rk = p.rk or h.t > 0 or p.rk is null) then 'columns were off' end
        when h.rk = p.rk and h.t is not distinct from p.t then 'same row'
        when h.t = p.t and h.hk = p.hk and starts_with(p.rk, h.rk || ' ') then 'first name only'
        when h.t = p.t and h.rk = p.hk and p.rk is not null then 'horse was the rider' end how
      from pg_temp.held h join pg_temp.page p on p.page_id = h.page_id and p.seq = h.seq) x where how is not null;
  for step in 1..2 loop
    create temp table waiting on commit drop as select row_uuid, page_id, case step when 1 then says when 2 then rk || '|' || hk end k from pg_temp.held h
      where (step = 1 or p_source = 'ebr' and h.t is null) and not exists (select 1 from pg_temp.pairs x where x.row_uuid = h.row_uuid);
    create temp table free on commit drop as select page_id, seq, case step when 1 then says when 2 then rk || '|' || hk end k from pg_temp.page p
      where not exists (select 1 from pg_temp.pairs x where (x.page_id, x.seq) = (p.page_id, p.seq));
    insert into pg_temp.pairs select row_uuid, page_id, seq, case when p_source = 'bbr' then 'columns were off' else 'only match' end from (
      select w.row_uuid, w.page_id, f.seq, count(*) over (partition by w.row_uuid) a, count(*) over (partition by f.page_id, f.seq) b
      from pg_temp.waiting w join pg_temp.free f on f.page_id = w.page_id and f.k = w.k) x where a = 1 and b = 1;
    drop table pg_temp.waiting, pg_temp.free;
  end loop;
  insert into records.run_fixes (run_uuid, source, page_id, seq, how, old, new)
  select row_uuid, p_source, page_id, seq, how, coalesce(d.was, '{}'), coalesce(d.is_now, '{}') from (
    select k.*, v.old, case
      -- columns that stood in the wrong place are replaced; otherwise the page only fills what we are missing
      when k.how in ('horse was the rider', 'columns were off') then v.page || jsonb_build_object('class_name', coalesce(h.class_name, v.page->>'class_name'))
        -- one member number, two names (married since): the name we hold stays, so nobody loses a name
        || case when k.how = 'columns were off' and h.rk <> p.rk then jsonb_build_object('rider_name', h.rider_name, 'rider_key', h.rider_key) else '{}' end
      else v.old || jsonb_strip_nulls(v.page) || jsonb_strip_nulls(v.old) || jsonb_build_object('run_type', v.page->'run_type')
        || case when k.how = 'first name only' then jsonb_build_object('rider_name', p.rider, 'rider_key', p.rk) else '{}' end end fixed
    from pg_temp.pairs k join pg_temp.held h using (row_uuid) join pg_temp.page p on p.page_id = k.page_id and p.seq = k.seq
    cross join lateral (select
      jsonb_build_object('rider_name', h.rider_name, 'rider_key', h.rider_key, 'horse_name', h.horse_name, 'horse_key', h.horse_key, 'class_name', h.class_name,
        'division', h.division, 'go_round', h.go_round, 'place', h.place, 'time_sec', h.time_sec, 'time_raw', h.time_raw, 'payout', h.payout,
        'points', h.points, 'horse_points', h.horse_points, 'owner', h.owner, 'rider_hometown', h.rider_hometown,
        'rider_member_id', h.rider_member_id, 'rider_native_id', h.rider_native_id, 'draw_order', h.draw_order, 'run_type', h.run_type) old,
      jsonb_build_object('rider_name', p.rider, 'rider_key', p.rk, 'horse_name', p.horse, 'horse_key', p.hk, 'class_name', p.class,
        'division', p.division, 'go_round', p.go, 'place', p.place, 'time_sec', p.seconds, 'time_raw', p.time_raw, 'payout', p.money,
        'points', p.points, 'horse_points', p.horse_points, 'owner', p.owner, 'rider_hometown', p.home,
        'rider_member_id', p.member, 'rider_native_id', p.member, 'draw_order', p.draw,
        'run_type', case when h.run_type = 'draw' and p.kind = 'run' then 'run' else h.run_type end) page) v) x
  cross join lateral (select jsonb_object_agg(key, a.value) was, jsonb_object_agg(key, b.value) is_now
    from jsonb_each(old) a join jsonb_each(fixed) b using (key) where a.value <> b.value) d;
  select count(*) into n from records.run_fixes where source = p_source and applied_at is null and new <> '{}';
  return n;
end $f$;

create function records.write_runs(p_source text, p_back boolean) returns integer language plpgsql security definer set search_path to '' as $f$
declare n integer;
begin
  update barrel_db.results r set rider_name = v.rider_name, rider_key = v.rider_key, horse_name = v.horse_name, horse_key = v.horse_key, class_name = v.class_name,
    division = v.division, go_round = v.go_round, place = v.place, time_sec = v.time_sec, time_raw = v.time_raw, payout = v.payout, points = v.points,
    horse_points = v.horse_points, owner = v.owner, rider_hometown = v.rider_hometown, rider_member_id = v.rider_member_id, rider_native_id = v.rider_native_id,
    draw_order = v.draw_order, run_type = v.run_type, source_platform = v.source_platform, event_name = v.event_name, event_date = v.event_date,
    event_end_date = v.event_end_date, city = v.city, state = v.state, dup_reason = v.dup_reason
  from (select x.* from records.run_fixes f join barrel_db.results h on h.row_uuid = f.run_uuid
    cross join lateral jsonb_populate_record(h, case when p_back then f.old else f.new end) x
    where f.source = p_source and f.new <> '{}' and (f.applied_at is not null) = p_back) v
  where r.row_uuid = v.row_uuid;
  get diagnostics n = row_count;
  update records.run_fixes set applied_at = case when p_back then null else now() end where source = p_source and (applied_at is not null) = p_back;
  return n;
end $f$;
create function records.apply_run_fixes(p_source text) returns integer language sql security definer set search_path to '' as $f$ select records.write_runs(p_source, false) $f$;
create function records.undo_run_fixes(p_source text) returns integer language sql security definer set search_path to '' as $f$ select records.write_runs(p_source, true) $f$;
revoke all on function records.barrel_key(text), records.plan_run_fixes(text), records.write_runs(text, boolean), records.apply_run_fixes(text), records.undo_run_fixes(text)
  from public, anon, authenticated;
