-- Name cleanup, part 4: every result opens its event.
-- WPRA rows: our first load dropped WPRA's event number. names_wpra() finds it again (423,401 of 423,518 rows, checked Dec 23), so each event
-- shows the name, producer, arena and ground rules from WPRA's own page. Rows with no number anywhere get an event made from name and date.
-- Events that came without a name take the name, venue and producer from raw.events.
-- Then names_run(), the one nightly job, and refresh_summaries() stops ranking "Horse 1" as a horse.

create or replace function horsegpt_read.names_event_ref(p_name text, p_date text) returns text language sql immutable parallel safe as $f$
  select case when p_name is not null and p_date is not null then 'nd-' || left(md5(p_name || '|' || p_date), 20) end $f$;

-- one town, date and class with two WPRA numbers (13 of 32,435) can't be told apart, so it is left out
create or replace function horsegpt_read.names_wpra() returns int language plpgsql security definer set search_path to '' as $f$
declare n int;
begin
  insert into horsegpt_read.ent_wpra_class as c (raw_name, raw_date, class_name, wpra_id)
  select w.rodeo_label, w.start_date, w.class_name, min(w.wpra_rodeo_id) from raw.wpra_results w
  where w.rodeo_label is not null and w.start_date is not null and w.class_name is not null and w.wpra_rodeo_id ~ '^[0-9]+$'
  group by 1, 2, 3 having count(distinct w.wpra_rodeo_id) = 1
  on conflict (raw_name, raw_date, class_name) do update set wpra_id = excluded.wpra_id where c.wpra_id <> excluded.wpra_id;
  get diagnostics n = row_count;
  return n;
end $f$;

create or replace function horsegpt_read.names_events() returns int language plpgsql security definer set search_path to '' as $f$
declare n int; t int := 0;
begin
  t := horsegpt_read.names_wpra();
  insert into horsegpt_read.ent_event as e (event_ref, made, raw_name, raw_date, name, start_date, city, state, venue, producer, platform, results, money, source_url, wpra_id)
  select g.ref, true, g.raw_name, g.raw_date, coalesce(x.name, g.raw_name), horsegpt_read.d(g.raw_date), g.city, g.state, coalesce(x.venue, g.venue),
    coalesce(x.producer, x.stock_contractor), g.platform, g.results, g.money, coalesce(x.source_url, g.source_url), g.wpra_id
  from (
    select coalesce('wpra-' || c.wpra_id, horsegpt_read.names_event_ref(r.event_name, r.event_date)) ref, c.wpra_id, min(r.event_name) raw_name,
      min(r.event_date) raw_date, max(r.city) city, max(r.state) state, max(nullif(btrim(r.venue), '')) venue, max(r.source_platform) platform,
      count(*) results, max(r.source_url) source_url,
      sum(r.payout) filter (where not horsegpt_read.barrel_dupe(r.source_platform, r.rider_key, r.event_date, r.payout)) money
    from barrel_db.results_money r
    left join horsegpt_read.ent_wpra_class c on c.raw_name = r.event_name and c.raw_date = r.event_date and c.class_name = r.class_name
      and r.source_platform = 'wpra.com'
    where r.source_event_id is null and r.event_name is not null and r.event_date is not null group by 1, 2) g
  left join raw.wpra_events x on x.wpra_id = g.wpra_id
  on conflict (event_ref) do update set name = excluded.name, city = excluded.city, state = excluded.state, venue = excluded.venue,
    producer = excluded.producer, platform = excluded.platform, results = excluded.results, money = excluded.money, source_url = excluded.source_url
  where (e.name, e.producer, e.results, e.money, e.city, e.state, e.venue) is distinct from
        (excluded.name, excluded.producer, excluded.results, excluded.money, excluded.city, excluded.state, excluded.venue);
  get diagnostics n = row_count; t := t + n;

  insert into horsegpt_read.ent_event as e (event_ref, made, name, start_date, city, state, venue, producer, platform, results, money, source_url, wpra_id)
  select b.event_ref, false, nullif(btrim(x.name), ''), coalesce(b.start_date, x.start_date), coalesce(b.city, nullif(btrim(x.city), '')),
    coalesce(b.state, nullif(btrim(x.state), '')), nullif(btrim(x.venue), ''), nullif(btrim(x.producer), ''), b.platform, b.results, b.money,
    coalesce(x.source_url, b.source_url), x.wpra_id
  from horsegpt_read.barrel_events b join (
    select distinct on (v.platform, v.event_id) v.platform, v.event_id, v.name, horsegpt_read.d(v.start_date) start_date, v.city, v.state, v.venue,
      v.producer_name producer, null::text source_url, null::text wpra_id
    from raw.events v order by v.platform, v.event_id, v.scraped_at desc nulls last) x
    on x.platform = b.platform and x.event_id = b.event_ref
  union all
  -- the same WPRA number in the other WPRA load ("wpra-circuit-123"); the state must agree
  select b.event_ref, false, x.name, coalesce(b.start_date, x.start_date), coalesce(b.city, x.city), coalesce(b.state, x.state), x.venue,
    coalesce(x.producer, x.stock_contractor), b.platform, b.results, b.money, x.source_url, x.wpra_id
  from horsegpt_read.barrel_events b join raw.wpra_events x on x.wpra_id = substring(b.event_ref from '^wpra-[a-z]+-([0-9]+)$')
  where b.platform = 'WPRA' and (b.state is null or x.state is null or b.state = x.state)
  on conflict (event_ref) do update set name = excluded.name, start_date = excluded.start_date, city = excluded.city, state = excluded.state,
    venue = excluded.venue, producer = excluded.producer, results = excluded.results, money = excluded.money, source_url = excluded.source_url
  where (e.name, e.venue, e.producer, e.results, e.city, e.state) is distinct from
        (excluded.name, excluded.venue, excluded.producer, excluded.results, excluded.city, excluded.state);
  get diagnostics n = row_count;
  return t + n;
end $f$;

-- the results of one event, whichever kind of number it has
create or replace function horsegpt_read.names_event_rows(p_ref text) returns setof barrel_db.results_money
language plpgsql stable security definer set search_path to '' as $f$
begin
  if p_ref ~ '^wpra-[0-9]+$' then return query
    select r.* from horsegpt_read.ent_wpra_class c join barrel_db.results_money r
      on r.event_date = c.raw_date and r.event_name = c.raw_name and r.class_name = c.class_name
    where c.wpra_id = substr(p_ref, 6) and r.source_event_id is null and r.source_platform = 'wpra.com';
  elsif p_ref like 'nd-%' then return query
    select r.* from horsegpt_read.ent_event v join barrel_db.results_money r on r.event_date = v.raw_date and r.event_name = v.raw_name
    where v.event_ref = p_ref and v.made and r.source_event_id is null and not (r.source_platform = 'wpra.com' and exists (
      select 1 from horsegpt_read.ent_wpra_class c where c.raw_name = r.event_name and c.raw_date = r.event_date and c.class_name = r.class_name));
  else return query select r.* from barrel_db.results_money r where r.source_event_id = p_ref;
  end if;
end $f$;

-- Everything, in order. Safe to run any time: nothing changes when no source changed.
create or replace function horsegpt_read.names_run() returns jsonb language plpgsql security definer set search_path to '' as $f$
declare v_run uuid := gen_random_uuid(); o jsonb;
begin
  if not pg_try_advisory_xact_lock(hashtext('horsegpt_read.names_run')) then return jsonb_build_object('busy', true); end if;
  o := jsonb_build_object('placeholders', horsegpt_read.names_placeholders(), 'events', horsegpt_read.names_events(),
    'found', horsegpt_read.names_find(), 'check_pairs', horsegpt_read.names_checks());
  o := o || jsonb_build_object('proven', horsegpt_read.names_prove());
  if horsegpt_read.names_setting('names_join_on') = 1 then o := o || jsonb_build_object('join', horsegpt_read.names_join(v_run)); end if;
  o := o || jsonb_build_object('joint_links', horsegpt_read.names_split());
  insert into horsegpt_read.ent_join_log (run_id, action, actor, after) values (v_run, 'run', 'nightly', o);
  return o;
end $f$;
revoke all on function horsegpt_read.names_wpra(), horsegpt_read.names_events(), horsegpt_read.names_event_rows(text), horsegpt_read.names_run() from public, anon, authenticated;

-- One line added to the live refresh_summaries(): placeholders can't rank on the barrel horse board. Stops if the line isn't where we expect it.
do $do$
declare d text := pg_get_functiondef('horsegpt_read.refresh_summaries()'::regprocedure);
  a text := 'where r.horse_key is not null and r.payout > 0 and horsegpt_read.d(r.event_date) is not null';
begin
  if position('names_no_horse' in d) > 0 then return; end if;
  if (length(d) - length(replace(d, a, ''))) <> length(a) then raise exception 'refresh_summaries() changed; add the placeholder line by hand'; end if;
  execute replace(d, a, a || ' and not horsegpt_read.names_no_horse(r.horse_key)');
end $do$;

-- 09:50 UTC, after the 09:30 refresh
select cron.schedule('horsegpt-names', '50 9 * * *', 'set statement_timeout = 0; select horsegpt_read.names_run()');

-- WPRA's own event pages, read again every week by scripts/loads/wpra_events (schedule and on/off are this row)
insert into pipeline.sources (slug, name, url, kind, login, rank, repull_every, enabled, fields_wanted, client_module, note)
values ('wpra_events', 'WPRA event pages', 'https://wpra.com', 'event schedule with name, producer, arena and ground rules',
        'none', 12, '7 days', true, 'name, dates, town, arena, producer, stock contractor, classes, ground rules', 'wpra_events',
        'Every event WPRA lists since 2014, by the same event number its results use.')
on conflict (slug) do nothing;
