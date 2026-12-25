-- Three more sites the hourly pull reads now reach the pages: eBarrelRacing, Better Barrel Races and Stockyard Events. Until now their newest shows
-- (after Nov 11, Oct 30 and Oct 24) stood nowhere. Each site gets a function that answers under the master columns and a line in records.pull_readers;
-- records.add_pulled() does the rest every night, as for the first four.
--   A show (a class, for Better Barrel Races) we hold is left as it is: a line that is the same is skipped, a new or changed one waits with the reason.
--   A run that already stands on another site's page of the same days waits too, so no run counts twice; the rest of its show goes in.
--   That goes for the four older sites too (SGP, WPRA, APRA, BarrelEntryPro). In one night they go first; a night later their shared runs wait like any other.
--   records.settings says how many shared runs make two pages meet. A line waits only for a run that is on a page, never for one that waits itself.
--   Prize money never waits: a line with pay the other page does not show for that run goes in for its money. It is a class result and no second run.
--   A show without a date waits a few days after it was read: nothing else says it is over.
-- Better Barrel Races prints no places and its last heading mixes no times with slow runs, so neither is filled in.
-- records.take_back_pulled(sources) takes a site's added lines back, should one turn out wrong. The undo uses it.
-- Runs after the first load of the three readers (their tables have to be there) and after 20261225_records_32_scored_sports.sql, inside one transaction.
-- Undo: UNDO_20261225_records_33_more_sites.sql.
set local statement_timeout = 0;

alter table records.pull_readers add column goes_first boolean not null default true;
comment on column records.pull_readers.goes_first is 'When one night brings a show from two sites, this site''s lines go in and the other''s wait. True for the four sites of records_27.';
insert into records.settings (key, value, note) values
  ('twin_runs', 3, 'two pages meet when at least this many runs, by rider and exact time, are on both: those runs go in once'),
  ('twin_days', 4, 'and the two shows are no more than this many days apart'),
  ('twin_pay_apart', 1, 'the pay of one run on two pages is the same pay when it differs by no more than this'),
  ('twin_undated_runs', 5, 'when one of the two has no date, at least this many runs have to be on both'),
  ('twin_undated_share', 0.5, 'and those are at least this share of the shorter list'),
  ('undated_wait_days', 3, 'a show without a date waits this many days after it was read');

create function records.pulled_ebarrelracing() returns table (line_key text, run jsonb, why text) language sql stable security definer set search_path to '' set work_mem to '128MB' as $f$
  with held as materialized (select r.source_event_id ref, coalesce(r.class_name, '') c, coalesce(r.rider_key, '') rider, coalesce(r.horse_key, '') horse, r.time_sec t, coalesce(r.payout, 0) pay
    from barrel_db.results r where r.source_event_id in (select 'ebr-' || p.post_id from raw.ebr_posts_pull p)),
  line as (select w.*, 'ebr-' || w.post_id ref, p.event_name, p.event_date, coalesce(p.event_end_date, p.event_date) end_date, h.ref is not null held
    from raw.ebr_runs_pull w join raw.ebr_posts_pull p using (post_id) left join (select distinct ref from held) h on h.ref = 'ebr-' || w.post_id)
  select w.post_id || '-' || w.row_no || case when w.held then '-now' else '' end, jsonb_build_object('source_view', 'pull', 'source_platform', 'eBarrelRacing', 'source_event_id', w.ref,
      'source_class_id', w.ref || '-' || records.slug_of(coalesce(w.class_name, 'class')), 'source_result_id', w.ref || '-r' || lpad(w.row_no::text, 5, '0'), 'event_name', w.event_name,
      'event_date', w.event_date, 'event_end_date', w.end_date, 'class_name', w.class_name, 'division', w.division, 'rider_name', w.rider_name, 'horse_name', w.horse_name, 'draw_order', w.draw,
      'place', case when w.place !~ '^0*$' then w.place end, 'time_raw', w.time_raw, 'payout', w.pay, 'source_url', w.source_url, 'pulled_at', w.pulled_at),
    case when w.held then 'we hold this show, and this line is new or changed since'
      when w.end_date is null and w.pulled_at::date + (select value::int from records.settings where key = 'undated_wait_days') > current_date then 'the show has no date and was read only days ago' end
  from line w where not exists (select 1 from held x where (x.ref, x.c, x.rider, x.horse, x.pay) = (w.ref, coalesce(w.class_name, ''), coalesce(records.barrel_key(w.rider_name), ''),
    coalesce(records.barrel_key(w.horse_name), ''), coalesce(w.pay, 0)) and x.t is not distinct from records.seconds_of(w.time_raw)) $f$;

create function records.pulled_better_barrel_races() returns table (line_key text, run jsonb, why text) language sql stable security definer set search_path to '' set work_mem to '128MB' as $f$
  with held as materialized (select r.source_class_id ref, coalesce(r.rider_key, '') rider, r.time_sec t, coalesce(r.payout, 0) pay
    from barrel_db.results r where r.source_event_id in (select 'bbr-' || c.show_id from raw.bbr_classes_pull c)),
  line as (select w.*, 'bbr-' || c.show_id ref, 'bbr-' || c.show_id || '-' || c.class_id class_ref, c.class_name, c.show_name, c.start_date, coalesce(c.end_date, c.start_date) end_date,
      regexp_match(c.place, '^(.*), *([^,]+)$') town, h.ref is not null held
    from raw.bbr_runs_pull w join raw.bbr_classes_pull c using (class_id) left join (select distinct ref from held) h on h.ref = 'bbr-' || c.show_id || '-' || c.class_id)
  select w.class_id || '-' || w.row_no || case when w.held then '-now' else '' end, jsonb_build_object('source_view', 'pull', 'source_platform', 'BBR', 'source_event_id', w.ref, 'source_class_id', w.class_ref,
      'source_result_id', w.class_ref || '-r' || lpad(w.row_no::text, 4, '0'), 'event_name', w.show_name, 'event_date', w.start_date, 'event_end_date', w.end_date,
      'city', w.town[1], 'state', records.state_code(w.town[2]), 'class_name', w.class_name, 'division', (regexp_match(w.division, '^([1-9])-?D$'))[1] || 'D',
      'rider_name', w.rider_name, 'rider_hometown', w.rider_hometown, 'rider_member_id', w.rider_member_id, 'rider_native_id', w.rider_member_id, 'horse_name', w.horse_name,
      'time_raw', w.time_raw, 'points', w.points, 'horse_points', w.horse_points, 'payout', w.pay, 'run_type', 'placing', 'source_url', w.source_url, 'pulled_at', w.pulled_at),
    case when w.held then 'we hold this class, and this line is new or changed since' end
  from line w where not exists (select 1 from held x where (x.ref, x.rider, x.pay) = (w.class_ref, coalesce(records.barrel_key(w.rider_name), ''), coalesce(w.pay, 0))
    and x.t is not distinct from records.seconds_of(w.time_raw)) $f$;

create function records.pulled_stockyard() returns table (line_key text, run jsonb, why text) language sql stable security definer set search_path to '' as $f$
  with held as materialized (select substring(r.source_url from '/events/([^?/]+)') slug, r.source_event_id ref, coalesce(r.class_name, '') c, coalesce(r.rider_key, '') rider, coalesce(r.horse_key, '') horse,
      r.time_sec t, coalesce(r.payout, 0) pay
    from barrel_db.results r where r.source_event_id in (select h.source_event_id from raw.stockyard_shows_pull p join barrel_db.results h
      on h.source_url in ('https://stockyardevents.com/events/' || p.slug || '?tab=results', 'https://stockyardevents.com/events/' || p.slug || '?tab=draw') where h.source_platform = 'Stockyard')),
  -- the site's own number for the show, when a list we hold gives it
  show as (select p.*, coalesce(h.ref, f.ref, 'stockyard-' || p.slug) ref, h.ref is not null held, regexp_match(p.place, '^(.*), *([^,]+)$') town
    from raw.stockyard_shows_pull p left join (select slug, min(ref) ref from held group by 1) h using (slug)
    left join lateral (select min(x.event_ref) ref from horsegpt_read.event_facts x where x.platform = 'Stockyard' and x.start_date = p.start_date and lower(btrim(x.name)) = lower(btrim(p.event_name))
      having count(distinct x.event_ref) = 1) f on true)
  select w.slug || '-' || w.row_no || case when s.held then '-now' else '' end, jsonb_build_object('source_view', 'pull', 'source_platform', 'Stockyard', 'source_event_id', s.ref,
      'source_class_id', s.ref || '-' || records.slug_of(coalesce(w.class_name, 'class')), 'source_result_id', s.ref || '-r' || lpad(w.row_no::text, 5, '0'), 'event_name', s.event_name,
      'event_date', s.start_date, 'event_end_date', coalesce(s.end_date, s.start_date), 'city', s.town[1], 'state', records.state_code(s.town[2]), 'venue', s.venue, 'class_name', w.class_name,
      -- the site prints "No Times" and "Scratched" over those lines and a dash for a time; a clock reading under "No Times" is a run that did not count
      'division', case w.division when 'No Times' then 'NT' when 'Scratched' then 'SCR' else w.division end, 'rider_name', w.rider_name, 'horse_name', w.horse_name,
      'place', case when w.place ~ '^[0-9]+$' then w.place end, 'time_raw', case when btrim(w.time_raw) = '-' then 'NT' else w.time_raw end, 'payout', w.pay, 'source_url', w.source_url, 'pulled_at', w.pulled_at),
    case when s.held then 'we hold this show, and this line is new or changed since'
      when coalesce(s.end_date, s.start_date) is null and s.pulled_at::date + (select value::int from records.settings where key = 'undated_wait_days') > current_date then 'the show has no date and was read only days ago' end
  from raw.stockyard_runs_pull w join show s using (slug)
  where not exists (select 1 from held x where (x.slug, x.c, x.rider, x.horse, x.pay) = (w.slug, coalesce(w.class_name, ''), coalesce(records.barrel_key(w.rider_name), ''),
    coalesce(records.barrel_key(w.horse_name), ''), coalesce(w.pay, 0)) and x.t is not distinct from records.seconds_of(w.time_raw)) $f$;

-- Lines whose run stands on another site's page, one we hold or one that goes in tonight, wait. One site at a time, so a line that waits holds back
-- nothing. Two shows of one site stay two: a futurity next to an open race is entered and paid on its own, though the same runs count for both.
-- WPRA's older lines carry no show number, so a show is its number or else its name and day.
create function records.hold_twins() returns integer language plpgsql security definer set search_path to '' set work_mem to '128MB' as $f$
declare s record; done integer := 0; n integer;
begin
  -- every line of a show counts for how many runs two pages share: the new ones, the ones we hold, and the ones that waited before
  for s in select source, goes_first from records.pull_readers where is_on order by not goes_first, source loop
    drop table if exists pg_temp.fresh, pg_temp.tonight, pg_temp.on_page, pg_temp.meets;
    create temp table tonight on commit drop as select l.line_key, l.run ->> 'source_platform' platform, l.run ->> 'source_event_id' ref, l.run ->> 'rider_key' rider,
        (l.run ->> 'time_sec')::numeric t, horsegpt_read.d(l.run ->> 'event_date') d, coalesce((l.run ->> 'payout')::numeric, 0) pay from records.pull_lines l
      where l.source = s.source and l.added_at is null and (l.run ->> 'time_sec')::numeric > 0;
    create temp table fresh on commit drop as select x.* from (select * from pg_temp.tonight
        union all select null, r.source_platform, r.source_event_id, r.rider_key, r.time_sec, horsegpt_read.d(r.event_date), 0 from (select distinct platform, ref from pg_temp.tonight) h
          join barrel_db.results r on r.source_event_id = h.ref and r.source_platform = h.platform where r.time_sec > 0 and r.dup_reason is null) x
      where (horsegpt_read.names_time_rule(x.platform, x.t)).says is null;
    analyze pg_temp.fresh;
    create temp table on_page on commit drop as
      select distinct f.line_key, f.ref, f.rider, f.t, f.d, f.pay, coalesce(r.payout, 0) other_pay, r.source_platform platform, coalesce(r.source_event_id, horsegpt_read.names_event_ref(r.event_name, r.event_date)) other, horsegpt_read.d(r.event_date) od, false tonight,
          case when r.source_event_id is null then r.event_name end by_name, case when r.source_event_id is null then r.event_date end by_day
        from pg_temp.fresh f join barrel_db.results r on r.rider_key = f.rider and r.time_sec = f.t where r.source_platform <> f.platform and r.dup_reason is null
      union select f.line_key, f.ref, f.rider, f.t, f.d, f.pay, coalesce((l.run ->> 'payout')::numeric, 0), l.run ->> 'source_platform', l.run ->> 'source_event_id', horsegpt_read.d(l.run ->> 'event_date'), true, null, null
        from pg_temp.fresh f join records.pull_lines l on l.run ->> 'rider_key' = f.rider and (l.run ->> 'time_sec')::numeric = f.t
          join records.pull_readers o on o.source = l.source where (not o.goes_first, o.source) < (not s.goes_first, s.source) and l.added_at is null and l.why is null;
    create temp table meets on commit drop as select o.ref, o.platform, o.other, o.tonight, bool_and(o.d is not null and o.od is not null) dated, count(distinct (o.rider, o.t)) hits, min(o.by_name) by_name, min(o.by_day) by_day
      from pg_temp.on_page o where coalesce(abs(o.od - o.d) <= (select value from records.settings where key = 'twin_days'), true) group by 1, 2, 3, 4;
    delete from pg_temp.meets m where m.hits < (select value from records.settings where key = case when m.dated then 'twin_runs' else 'twin_undated_runs' end);
    -- without a date the same names can meet in another year, so most of the shorter list has to agree
    delete from pg_temp.meets m where not m.dated and m.hits < (select value from records.settings where key = 'twin_undated_share') * least(
      (select count(distinct (f.rider, f.t)) from pg_temp.fresh f where f.ref = m.ref),
      case when m.tonight then (select count(distinct (l.run ->> 'rider_key', l.run ->> 'time_sec')) from records.pull_lines l where l.added_at is null and l.why is null
          and l.run ->> 'source_event_id' = m.other and (l.run ->> 'time_sec')::numeric > 0)
        when m.by_name is not null then (select count(distinct (r.rider_key, r.time_sec)) from barrel_db.results r where r.source_event_id is null and (r.event_name, r.event_date) = (m.by_name, m.by_day) and r.time_sec > 0)
        else (select count(distinct (r.rider_key, r.time_sec)) from barrel_db.results r where r.source_event_id = m.other and r.time_sec > 0) end);
    drop table if exists pg_temp.shared;
    create temp table shared on commit drop as select o.line_key, bool_or(o.pay = 0 or abs(o.other_pay - o.pay) <= (select value from records.settings where key = 'twin_pay_apart')) nothing_new
      from pg_temp.on_page o join pg_temp.meets m on (m.ref, m.platform, m.other, m.tonight) = (o.ref, o.platform, o.other, o.tonight)
      where o.line_key is not null and coalesce(abs(o.od - o.d) <= (select value from records.settings where key = 'twin_days'), true) group by 1;
    update records.pull_lines l set run = l.run || '{"run_type": "pay of a run on another page"}' from pg_temp.shared x
      where (l.source, l.line_key) = (s.source, x.line_key) and l.added_at is null and l.why is null and not x.nothing_new;
    update records.pull_lines l set why = 'this run stands on the page of another site' from pg_temp.shared x
      where (l.source, l.line_key) = (s.source, x.line_key) and l.added_at is null and x.nothing_new and (l.why is null or l.why like '%new or changed since');
    get diagnostics n = row_count; done := done + n;
  end loop;
  return done;
end $f$;

select records.edit_fn('records.add_pulled()', array[['s.source, s.settle_days, s.fn::regproc);
  end loop;', 's.source, s.settle_days, s.fn::regproc);
  end loop;
  perform records.hold_twins();']], '33');
-- the run is counted on the page it stood on first
select records.edit_fn('records.read_name_runs()', array[
  ['case when r.time_sec > 0 and not exists', 'case when r.time_sec > 0 and r.run_type is distinct from ''pay of a run on another page'' and not exists'],
  ['coalesce(r.time_sec, 0) = 0 and records.pays_only(r.class_name) paid_only', 'coalesce(r.time_sec, 0) = 0 and records.pays_only(r.class_name) or r.run_type is not distinct from ''pay of a run on another page'' paid_only']], '33');

-- what the sites named here added goes, with the pages made for it; the pulled lines stay in raw. Switch the site off in records.pull_readers first,
-- or the next night adds them again
create function records.take_back_pulled(p_sources text[]) returns integer language plpgsql security definer set search_path to '' set work_mem to '256MB' as $f$
declare n integer; refs text[] := array(select distinct run ->> 'source_event_id' from records.pull_lines where added_at is not null and source = any (p_sources));
  first_add timestamptz := (select min(added_at) from records.pull_lines where source = any (p_sources));
begin
  drop table if exists pg_temp.touched, pg_temp.mine, pg_temp.no_runs, pg_temp.their_pages, pg_temp.keep_changes, pg_temp.old_totals, pg_temp.keep_names, pg_temp.keep_links, pg_temp.keep_adds;
  create temp table touched on commit drop as select distinct k.kind, k.k from records.pull_lines l
    cross join lateral (values ('rider', l.run ->> 'rider_key'), ('horse', l.run ->> 'horse_key')) k(kind, k) where l.added_at is not null and l.source = any (p_sources) and k.k is not null;
  -- names first counted for these lines, and for no other site's since
  create temp table mine on commit drop as select c.* from records.name_counts c join pg_temp.touched t on (t.kind, t.k) = (c.kind, c.name_key) where c.counted_at >= first_add
    and not exists (select 1 from records.pull_lines l where l.added_at >= first_add and l.source <> all (p_sources) and l.run ->> (c.kind || '_key') = c.name_key);
  delete from barrel_db.results r using records.pull_lines l where l.added_at is not null and l.source = any (p_sources) and r.row_uuid = l.run_uuid;
  get diagnostics n = row_count;
  perform records.recount_touched();
  delete from barrel_db.riders p using pg_temp.mine c where c.kind = 'rider' and c.old is null and p.rider_key = c.name_key and not exists (select 1 from barrel_db.results r where r.rider_key = p.rider_key);
  delete from barrel_db.horses h using pg_temp.mine c where c.kind = 'horse' and c.old is null and h.horse_key = c.name_key and not exists (select 1 from barrel_db.results r where r.horse_key = h.horse_key);
  update barrel_db.riders p set results = o.results, horses = o.horses, sources = o.sources, usd_won = o.usd_won, hometown = o.hometown
    from pg_temp.mine c cross join lateral jsonb_populate_record(null::barrel_db.riders, c.old) o where c.kind = 'rider' and c.old is not null and p.rider_key = c.name_key;
  update barrel_db.horses h set results = o.results, riders = o.riders, sources = o.sources, usd_won = o.usd_won, first_date = o.first_date, last_date = o.last_date
    from pg_temp.mine c cross join lateral jsonb_populate_record(null::barrel_db.horses, c.old) o where c.kind = 'horse' and c.old is not null and h.horse_key = c.name_key;
  delete from records.name_counts x using pg_temp.mine c where (x.kind, x.name_key) = (c.kind, c.name_key);
  perform horsegpt_read.count_events(refs);

  -- the page job's own undo (records_21) takes back all that is left in its lists, so everything that stays steps aside first
  create temp table no_runs on commit drop as select t.* from pg_temp.touched t where case t.kind when 'rider' then not exists (select 1 from barrel_db.results r where r.rider_key = t.k)
    else not exists (select 1 from barrel_db.results r where r.horse_key = t.k) end;
  create temp table their_pages on commit drop as select o.kind, o.slug, bool_and(x.k is not null) empty from records.on_page() o left join pg_temp.no_runs x on (x.kind, x.k) = (o.kind, o.name_key)
    where exists (select 1 from pg_temp.touched t join records.on_page() q on (q.kind, q.name_key) = (t.kind, t.k) where (q.kind, q.slug) = (o.kind, o.slug)) group by 1, 2;
  create temp table keep_changes on commit drop as select c.* from records.page_changes c left join pg_temp.their_pages p using (kind, slug) where p.slug is null or c.made and not (p.empty and c.at >= first_add);
  create temp table old_totals on commit drop as select c.* from records.page_changes c join pg_temp.their_pages p using (kind, slug) where not c.made and c.at < first_add;
  create temp table keep_names on commit drop as select x.* from records.page_names x left join pg_temp.no_runs z on (z.kind, z.k) = (x.kind, x.name_key) where z.k is null or x.at < first_add;
  create temp table keep_links on commit drop as select l.* from records.page_links l where l.at < first_add
    or not exists (select 1 from pg_temp.their_pages p where p.empty and (p.kind, p.slug) in (('horse', l.horse_slug), ('rider', l.person_slug)));
  create temp table keep_adds on commit drop as select x.* from records.list_adds x left join pg_temp.no_runs z on (z.kind, z.k) = (x.kind, x.name_key) where z.k is null or x.at < first_add;
  delete from records.page_changes c using pg_temp.keep_changes k where (c.kind, c.slug) = (k.kind, k.slug);
  delete from records.page_names c using pg_temp.keep_names k where (c.kind, c.name_key) = (k.kind, k.name_key);
  delete from records.page_links c using pg_temp.keep_links k where (c.horse_slug, c.person_slug) = (k.horse_slug, k.person_slug);
  delete from records.list_adds c using pg_temp.keep_adds k where (c.kind, c.name_key) = (k.kind, k.name_key);
  perform records.undo_pages();
  delete from records.page_changes; delete from records.page_names; delete from records.page_links; delete from records.list_adds;
  insert into records.page_changes select * from pg_temp.keep_changes union all select * from pg_temp.old_totals;
  insert into records.page_names select * from pg_temp.keep_names;
  insert into records.page_links select * from pg_temp.keep_links;
  insert into records.list_adds select * from pg_temp.keep_adds;

  delete from records.pull_lines where source = any (p_sources);
  delete from records.pull_shows s where s.event_ref = any (refs) and not exists (select 1 from records.pull_lines l where l.added_at is not null and l.run ->> 'source_event_id' = s.event_ref);
  perform records.read_classes();
  perform horsegpt_read.names_events();
  -- pages that stood only on what these lines said
  delete from horsegpt_read.ent_event e where not e.made and e.event_ref = any (refs) and (not exists (select 1 from barrel_db.results r where r.source_event_id = e.event_ref)
    or e.wpra_id is null and not exists (select 1 from horsegpt_read.event_facts f where (f.platform, f.event_ref) = (e.platform, e.event_ref)));
  return n;
end $f$;
comment on function records.take_back_pulled(text[]) is 'Takes back every result these sites added, with the pages made for them. The pulled lines stay in raw. A run another site held back because it stood on these pages stays out: that show is held by then. Taking back all three sites, as the undo does, leaves none.';
revoke all on function records.pulled_ebarrelracing(), records.pulled_better_barrel_races(), records.pulled_stockyard(), records.hold_twins(), records.take_back_pulled(text[]) from public, anon, authenticated;

insert into records.pull_readers (source, fn, note, goes_first) values
  ('ebarrelracing', 'records.pulled_ebarrelracing', 'raw.ebr_runs_pull and raw.ebr_posts_pull', false),
  ('better_barrel_races', 'records.pulled_better_barrel_races', 'raw.bbr_runs_pull and raw.bbr_classes_pull', false),
  ('stockyard', 'records.pulled_stockyard', 'raw.stockyard_runs_pull and raw.stockyard_shows_pull', false);

select records.add_pulled();
select records.read_classes();
select horsegpt_read.names_events();
