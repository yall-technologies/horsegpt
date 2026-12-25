-- The site readers fill raw tables, and nothing carried those lines on to the results. 19,453 lines pulled on Dec 19 never reached a page, the 2026
-- National Finals among them (barrel runs mostly; poles, practice and running orders too, each read as what it is). records.add_pulled() does it every night: a show or class we don't hold goes in under the master
-- columns, with its name, dates, town and arena. Every other line waits in records.pull_lines with the reason, and nothing already held is changed:
--   WPRA: a rodeo we don't hold. SGP: a class we don't hold, on the page of its show when we hold other classes of it. BarrelEntryPro: a show we don't
--   hold. APRA: the newest report of a rodeo. A line with no time and no pay is only the order of go
--   A new or changed line of a rodeo, class or show we already hold waits: it may be the same run, corrected. That goes for lines this job added too
-- PRCA's barrel runs are left out: WPRA lists every one of those rodeos, so they would count twice. EWU and France Galop are not barrel races.
-- A new site is one function that answers with the same three columns and one line in records.pull_readers.
-- Prize money paid without a run (WPRA's guaranteed money) stays in the money and no longer counts as a run.
-- Runs after 20261225_records_26_arena_377.sql, inside one transaction. Undo: UNDO_20261225_records_27_pulled_results.sql.
set local statement_timeout = 0;

create table records.pull_readers (
  source text primary key, fn text not null, settle_days integer not null default 2 check (settle_days >= 0), is_on boolean not null default true, note text not null);
comment on column records.pull_readers.settle_days is 'A show goes in this many days after its last day, so a half-finished leaderboard never does.';
create table records.pull_lines (
  source text not null, line_key text not null, run_uuid uuid not null default gen_random_uuid() unique, run jsonb not null, why text,
  seen_at timestamptz not null default now(), added_at timestamptz, primary key (source, line_key));
comment on table records.pull_lines is 'Pulled lines that are no result yet (added_at is null; why says what is in the way), and those this job added.';
create table records.pull_shows (
  platform text not null, event_ref text not null, name text, start_date date, end_date date, city text, state text, venue text, address text,
  details jsonb not null default '[]', source_url text, at timestamptz not null default now(), primary key (platform, event_ref));
comment on table records.pull_shows is 'What the site said about each show this job added.';
alter table records.pull_readers enable row level security; alter table records.pull_lines enable row level security; alter table records.pull_shows enable row level security;
revoke all on records.pull_readers, records.pull_lines, records.pull_shows from public, anon, authenticated;

insert into records.pull_readers (source, fn, note) values
  ('wpra', 'records.pulled_wpra', 'raw.wpra_results_pull'), ('sgp', 'records.pulled_sgp', 'raw.sgp_runs_pull and raw.sgp_events_pull'),
  ('barrelentrypro', 'records.pulled_barrelentrypro', 'raw.barrelentrypro_runs and raw.barrelentrypro_events'),
  ('apra', 'records.pulled_apra', 'raw.apra_results_rows and raw.apra_results_files');

-- "1,000.000" as a number; words and noughts are no time
create function records.seconds_of(p text) returns numeric language sql immutable set search_path to '' as $f$
  select case when btrim(p) ~ '^[0-9][0-9,]*(\.[0-9]+)?$' then nullif(replace(btrim(p), ',', '')::numeric, 0) end $f$;
create function records.slug_of(p text) returns text language sql immutable set search_path to '' as $f$
  select btrim(regexp_replace(lower(p), '[^a-z0-9]+', '-', 'g'), '-') $f$;
create function records.pays_only(p_class text) returns boolean language sql immutable set search_path to '' as $f$
  select coalesce(p_class ~* '\mguaranteed? prize money\M', false) $f$;

-- Each reader answers with the lines we don't hold: a key, the run under the master columns, and what is in the way, if anything.
create function records.pulled_wpra() returns table (line_key text, run jsonb, why text) language sql stable security definer set search_path to '' set work_mem to '128MB' as $f$
  with held as materialized (select distinct w.wpra_rodeo_id id from raw.wpra_results w union select distinct substring(r.source_event_id from '^wpra-[a-z]+-([0-9]+)$')
      from barrel_db.results r where r.source_platform = 'WPRA'),
  known as materialized (select distinct w.wpra_rodeo_id id, w.go_name_raw go, w.rider, coalesce(w.time_raw, '') t, coalesce(nullif(regexp_replace(w.payoff, '[^0-9.]', '', 'g'), '')::numeric, 0) pay
      from raw.wpra_results w where w.wpra_rodeo_id in (select p.rodeo_id from raw.wpra_results_pull p)
      union select substring(l.run ->> 'source_event_id' from '[0-9]+$'), l.run ->> 'class_name', l.run ->> 'rider_name', coalesce(l.run ->> 'time_raw', ''), coalesce((l.run ->> 'payout')::numeric, 0)
      from records.pull_lines l where l.source = 'wpra' and l.added_at is not null),
  line as (select p.*, 'wpra-prorodeo-' || p.rodeo_id ref, regexp_match(p.rodeo, '^(.*), ([A-Z]{2}) (\d\d/\d\d/\d{4})(?: - (\d\d/\d\d/\d{4}))?$') m,
      -- futurity and derby lines print the horse behind the rider: Rider Name "Horse Name"
      coalesce(regexp_match(p.rider_name, '^(.*\S) +"([^"]+)"$'), array[p.rider_name, null]) who,
      row_number() over (partition by p.rodeo_id, p.go_name, p.rider_name, p.time_or_score order by p.pulled_at desc, p.row_key) nth,
      min(p.time_or_score) over same <> max(p.time_or_score) over same and min(p.pulled_at) over same <> max(p.pulled_at) over same changed
    from raw.wpra_results_pull p window same as (partition by p.rodeo_id, p.go_name, p.rider_name))
  select l.row_key, jsonb_build_object('source_view', 'pull', 'source_platform', 'WPRA', 'source_event_id', l.ref, 'source_class_id', l.ref || '-' || records.slug_of(l.go_name),
      'source_result_id', l.ref || '-' || l.row_key, 'event_name', l.m[1] || ', ' || l.m[2] || ' ' || l.rodeo_type, 'event_date', horsegpt_read.us_day(l.m[3]),
      'event_end_date', horsegpt_read.us_day(coalesce(l.m[4], l.m[3])), 'city', l.m[1], 'state', l.m[2], 'class_name', l.go_name, 'rider_name', l.who[1], 'horse_name', l.who[2], 'place', l.place::text,
      'time_raw', l.time_or_score, 'payout', l.money, 'run_type', case when records.pays_only(l.go_name) then 'pay' end, 'source_url', l.source_url, 'pulled_at', l.pulled_at),
    case when l.nth > 1 then 'an older print of the same line' when h.id is not null then 'we hold this rodeo, and WPRA has changed this line since'
      when l.changed then 'WPRA printed two times for this run' end
  from line l left join held h on h.id = l.rodeo_id
  where not exists (select 1 from known k where (k.id, k.go, k.rider, k.t, k.pay) = (l.rodeo_id, l.go_name, l.who[1], coalesce(l.time_or_score, ''), coalesce(l.money, 0))) $f$;

create function records.pulled_sgp() returns table (line_key text, run jsonb, why text) language sql stable security definer set search_path to '' set work_mem to '128MB' as $f$
  with ours as materialized (select substring(r.source_url from 'evt=(\d+)') evt, min(r.source_event_id) ref from barrel_db.results r where r.source_platform = 'SGP' group by 1),
  held as materialized (select r.source_url, coalesce(r.rider_key, '') rider, coalesce(r.horse_key, '') horse, coalesce(r.time_raw, '') t, coalesce(r.payout, 0) pay from barrel_db.results r
    where r.source_platform = 'SGP' and r.source_url in (select w.source_url from raw.sgp_runs_pull w)),
  line as (select w.*, h.source_url is not null held from raw.sgp_runs_pull w left join (select distinct source_url from held) h using (source_url)
    where not exists (select 1 from held x where (x.source_url, x.rider, x.horse, x.t, x.pay)
      = (w.source_url, coalesce(records.barrel_key(w.rider_name), ''), coalesce(records.barrel_key(w.horse_name), ''), coalesce(w.time_raw, ''), coalesce(w.earnings, 0)))),
  show as (select e.*, coalesce(o.ref, 'sgp-' || e.event_id) ref, horsegpt_read.us_day(left(e.dates_text, 10)) d1, horsegpt_read.us_day(right(e.dates_text, 10)) d2, regexp_match(e.city_state, '^(.*), *([A-Za-z]{2})$') town
    from raw.sgp_events_pull e left join ours o on o.evt = e.event_id)
  select w.event_id || '-' || w.class_id || '-' || w.row_no || case when w.held then '-now' else '' end, jsonb_build_object('source_view', 'pull', 'source_platform', 'SGP', 'source_event_id', s.ref, 'source_class_id', s.ref || '-' || w.class_id,
      'source_result_id', s.ref || '-' || w.class_id || '-r' || lpad(w.row_no::text, 5, '0'), 'event_name', s.event_name, 'event_date', s.d1, 'event_end_date', s.d2, 'city', s.town[1], 'state', upper(s.town[2]),
      'venue', s.venue, 'class_name', 'Barrel Race - ' || w.class_name, 'rider_name', w.rider_name, 'rider_native_id', w.rider_site_id, 'rider_member_id', w.member_number, 'horse_name', w.horse_name,
      'horse_native_id', w.horse_site_id, 'horse_reg_no', nullif(upper(btrim(w.registration_number)), 'X'), 'owner', w.owner_name, 'draw_order', w.draw,
      -- a class with no times is printed in the order of go, numbered from 1; that number is no place
      'place', case when w.time_raw is not null then w.place end, 'time_raw', w.time_raw, 'payout', w.earnings, 'source_url', w.source_url, 'pulled_at', w.pulled_at),
    case when w.held then 'we hold this class, and this line is new or changed since' when w.pulled_at::date <= s.d2 then 'read before the show was over' end
  from line w join show s on s.event_id = w.event_id $f$;

create function records.pulled_barrelentrypro() returns table (line_key text, run jsonb, why text) language sql stable security definer set search_path to '' as $f$
  with held as materialized (select r.source_url, r.rider_key rider, r.horse_key horse, r.time_sec t from barrel_db.results r where r.source_url in (select w.source_url from raw.barrelentrypro_runs w))
  select w.entry_id || case when h.source_url is not null then '-now' else '' end, jsonb_build_object('source_view', 'pull', 'source_platform', 'BarrelEntryPro', 'source_event_id', 'bep-' || w.event_id, 'source_class_id', 'bep-' || w.class_id, 'source_result_id', 'bep-' || w.entry_id,
      'event_name', btrim(regexp_replace(w.event_name, '\${2,}', '$', 'g')), 'event_date', w.event_date, 'event_end_date', w.event_date, 'city', btrim(w.city), 'state', w.state, 'venue', btrim(w.venue), 'class_name', w.class_name,
      -- an office fills the horse with a bare number when nobody gave a name
      'rider_name', w.rider_name, 'rider_native_id', w.rider_site_id, 'horse_name', case when w.horse_name ~ '[[:alpha:]]' then w.horse_name end, 'horse_native_id', w.horse_site_id, 'draw_order', w.draw_position::text,
      'time_raw', w.final_time::text, 'source_url', w.source_url, 'pulled_at', w.pulled_at),
    case when h.source_url is not null then 'we hold this show, and this line is new or changed since' when w.event_status is distinct from 'complete' then 'the site does not say the show is over' end
  from raw.barrelentrypro_runs w left join (select distinct source_url from held) h using (source_url)
  where not exists (select 1 from held x where x.source_url = w.source_url and x.rider is not distinct from records.barrel_key(w.rider_name) and x.t is not distinct from w.final_time
    and (w.horse_name !~ '[[:alpha:]]' or x.horse is not distinct from records.barrel_key(w.horse_name))) $f$;

create function records.pulled_apra() returns table (line_key text, run jsonb, why text) language sql stable security definer set search_path to '' as $f$
  with report as (select f.*, regexp_replace(f.rodeo, '^(.*\m([A-Z]{2,3})\M.*?) \2$', '\1') label,
      -- "05-12-2026", or "24-01" with the year in the next column
      regexp_match(case when f.date_from ~ '^\d+-\d+$' then f.date_from || '-' || f.date_to else f.date_from end, '^(\d{1,2})-(\d{1,2})-(\d{4})$') d1, regexp_match(f.date_to, '^(\d{1,2})-(\d{1,2})-(\d{4})$') d2
    from raw.apra_results_files f where not exists (select 1 from barrel_db.results r where r.source_url = f.source_url)),
  newest as (select r.*, 'apra_' || records.slug_of(r.label) slug, row_number() over (partition by records.slug_of(r.label) order by r.posted_at desc nulls last, r.media_id desc) nth from report r),
  line as materialized (select w.*, records.barrel_key(w.competitor) k, records.seconds_of(w.mark) t from raw.apra_results_rows w join report using (media_id) where w.event ~ '\mBARREL'),
  ran as materialized (select r.source_event_id ref, r.rider_key k, r.time_sec t, count(*) over (partition by r.source_event_id) n from barrel_db.results r where r.source_platform = 'APRA' and r.time_sec > 0),
  -- the same rodeo when half of the shorter list is in both; one rider with the same time somewhere else is chance
  twin as (select distinct media_id from (select l.media_id, ran.ref, ran.n, count(distinct (l.k, l.t)) hits from line l join ran on ran.k = l.k and ran.t = l.t group by 1, 2, 3) x
    join (select media_id, count(*) n from line where t is not null group by 1) m using (media_id) where x.hits * 2 >= least(x.n, m.n)),
  -- the newest report may leave the date out where an earlier one gave it
  dated as (select distinct on (slug) slug, d1, d2 from newest where d1 is not null order by slug, nth),
  show as (select n.media_id, n.label, n.nth, n.slug || case when exists (select 1 from barrel_db.results r where r.source_event_id = n.slug) then '-' || n.media_id else '' end ref, t.media_id is not null held,
      horsegpt_read.us_day(d.d1[2] || '/' || d.d1[1] || '/' || d.d1[3]) from_day, horsegpt_read.us_day(d.d2[2] || '/' || d.d2[1] || '/' || d.d2[3]) to_day
    from newest n left join twin t using (media_id) left join dated d using (slug))
  select w.media_id || '-' || w.row_no, jsonb_build_object('source_view', 'pull', 'source_platform', 'APRA', 'source_event_id', s.ref, 'source_class_id', s.ref || '-' || records.slug_of(w.event),
      'source_result_id', s.ref || '-r' || lpad(w.row_no::text, 5, '0'), 'event_name', s.label, 'event_date', s.from_day, 'event_end_date', coalesce(s.to_day, s.from_day),
      'state', substring(s.label from '\m(NSW|VIC|QLD|TAS|SA|WA|NT|ACT)\M'), 'country', 'AU', 'class_name', w.event, 'discipline', 'barrel racing', 'go_round', w.round::text, 'rider_name', w.competitor,
      'place', nullif(w.place, 0)::text, 'time_raw', w.mark, 'payout', w.money, 'payout_currency', 'AUD', 'source_url', w.source_url, 'pulled_at', w.pulled_at),
    case when s.held then 'we hold this rodeo from another report' when s.nth > 1 then 'a newer report of this rodeo is out' when s.label is null then 'the report does not say which rodeo' end
  from line w join show s using (media_id) $f$;

-- the names in pg_temp.touched get their runs, money and dates counted again; what the list said before is kept for the undo
create function records.recount_touched() returns integer language plpgsql security definer set search_path to '' set work_mem to '256MB' as $f$
declare n integer; m integer;
begin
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
  from (select t.k, count(r.rider_key) n, count(distinct r.horse_key) others, count(distinct r.source_platform) sources,
      sum(r.payout) filter (where coalesce(r.payout_currency, 'USD') = 'USD') won, min(r.rider_hometown) home
    from pg_temp.touched t left join barrel_db.results_money r on r.rider_key = t.k and r.sport is null and r.counts_as is null where t.kind = 'rider' group by 1) c where p.rider_key = c.k;
  get diagnostics n = row_count;
  update barrel_db.horses h set results = c.n, riders = c.others, sources = c.sources, usd_won = c.won, first_date = c.f, last_date = c.l
  from (select t.k, count(r.horse_key) n, count(distinct r.rider_key) others, count(distinct r.source_platform) sources,
      sum(r.payout) filter (where coalesce(r.payout_currency, 'USD') = 'USD') won, min(r.event_date) f, max(r.event_date) l
    from pg_temp.touched t left join barrel_db.results_money r on r.horse_key = t.k and r.sport is null and r.counts_as is null where t.kind = 'horse' group by 1) c where h.horse_key = c.k;
  get diagnostics m = row_count; return n + m;
end $f$;

create function records.add_pulled() returns jsonb language plpgsql security definer set search_path to '' set work_mem to '128MB' as $f$
declare s record; added integer; names integer := 0; refs text[];
begin
  if not pg_try_advisory_xact_lock(hashtext('records.add_pulled')) then return jsonb_build_object('busy', true); end if;
  delete from records.pull_lines where added_at is null;
  for s in select * from records.pull_readers where is_on order by source loop
    execute format('insert into records.pull_lines (source, line_key, run, why) select %L, x.line_key, x.run || jsonb_build_object(
        ''rider_key'', records.barrel_key(x.run ->> ''rider_name''), ''horse_key'', records.barrel_key(x.run ->> ''horse_name''), ''time_sec'', t.t,
        ''run_type'', coalesce(x.run ->> ''run_type'', case when (x.run ->> ''payout'')::numeric > 0 then ''placing'' when nullif(x.run ->> ''time_raw'', '''') is null then ''draw'' else ''run'' end)),
      coalesce(case when records.barrel_key(x.run ->> ''rider_name'') is null then ''no rider'' end, x.why, case
        when x.run ->> ''event_name'' is null then ''the show has no name yet''
        when t.t is null and x.run ->> ''time_raw'' !~* ''^(0*\.?0*|nt|no time|scr|scratch(ed)?|dq|dnr|dns|to|do|ns)$'' then ''the time can not be read''
        when x.run ->> ''place'' !~ ''^\d+$'' then ''the place can not be read''
        when (x.run ->> ''event_end_date'')::date + %s > current_date then ''the show is not over long enough'' end)
      from %s() x cross join lateral (select records.seconds_of(x.run ->> ''time_raw'') t) t on conflict (source, line_key) do nothing', s.source, s.settle_days, s.fn::regproc);
  end loop;

  insert into barrel_db.results select r.* from records.pull_lines l
    cross join lateral jsonb_populate_record(null::barrel_db.results, l.run || jsonb_build_object('row_uuid', l.run_uuid)) r where l.added_at is null and l.why is null;
  get diagnostics added = row_count;
  if added > 0 then
    drop table if exists pg_temp.touched;
    create temp table touched on commit drop as select distinct k.kind, k.k from records.pull_lines l
      cross join lateral (values ('rider', l.run ->> 'rider_key'), ('horse', l.run ->> 'horse_key')) k(kind, k) where l.added_at is null and l.why is null and k.k is not null;
    insert into records.pull_shows (platform, event_ref, name, start_date, end_date, city, state, venue, source_url)
      select distinct on (1, 2) r ->> 'source_platform', r ->> 'source_event_id', r ->> 'event_name', (r ->> 'event_date')::date, (r ->> 'event_end_date')::date, r ->> 'city', r ->> 'state', r ->> 'venue',
        regexp_replace(r ->> 'source_url', '&categ=.*$', '') from (select l.run r from records.pull_lines l where l.added_at is null and l.why is null) x order by 1, 2
      on conflict do nothing;
    refs := array(select distinct l.run ->> 'source_event_id' from records.pull_lines l where l.added_at is null and l.why is null);
    update records.pull_lines set added_at = now() where added_at is null and why is null;
    -- an unread class name counts as barrels: poles and practice have to be known before anybody's runs and money are
    perform records.read_class_names();
    names := records.recount_touched();
    perform horsegpt_read.count_events(refs);
  end if;
  return jsonb_build_object('added', added, 'shows', coalesce(cardinality(refs), 0), 'names', names,
    'waiting', (select jsonb_object_agg(w.why, w.n) from (select why, count(*) n from records.pull_lines where added_at is null group by 1) w));
end $f$;
comment on function records.add_pulled() is 'Pulled lines we do not hold become results; the rest wait in records.pull_lines with the reason. Safe to run any time.';
revoke all on function records.seconds_of(text), records.slug_of(text), records.pays_only(text), records.pulled_wpra(), records.pulled_sgp(), records.pulled_barrelentrypro(),
  records.pulled_apra(), records.recount_touched(), records.add_pulled() from public, anon, authenticated;

-- what the site said about a new show; any other list we hold on it goes first
select records.edit_fn('horsegpt_read.read_event_facts()', array[
  ['union all select 6, ''eBarrelRacing yearly lists''', 'union all select 7, ''records.pull_shows'', s.platform, s.event_ref, s.name, s.start_date, s.end_date, s.city, s.state, s.venue, s.address, null, s.details, s.source_url from records.pull_shows s
      where not (s.platform = ''WPRA'' and exists (select 1 from raw.wpra_events x where x.wpra_id = substring(s.event_ref from ''[0-9]+$'')))
    union all select 6, ''eBarrelRacing yearly lists''']], '27');
select records.edit_fn('records.read_name_runs()', array[
  ['x.t, count(*)::int lines,', 'x.t, count(*)::int lines, (count(*) filter (where x.paid_only))::int paid_only,'],
  ['then r.payout else 0 end pay', 'then r.payout else 0 end pay, coalesce(r.time_sec, 0) = 0 and records.pays_only(r.class_name) paid_only'],
  ['case when o.t is null then o.lines else 1 end', 'case when o.t is null then o.lines - o.paid_only else 1 end']], '27');
select records.edit_fn('public.horsegpt_event_counts(text,text,text)', array[
  ['count(*) filter (where x.t is null))', 'count(*) filter (where x.t is null and not x.paid_only))'],
  ['then round(r.time_sec, 3) end t', 'then round(r.time_sec, 3) end t, coalesce(r.time_sec, 0) = 0 and records.pays_only(r.class_name) paid_only']], '27');

select records.add_pulled();
select records.read_classes();
select horsegpt_read.names_events();
-- 09:00 UTC, before the classes (09:10), the boards (09:30) and the names (09:50)
select cron.schedule('horsegpt-new-results', '0 9 * * *', 'set statement_timeout = 0; select records.add_pulled()');
