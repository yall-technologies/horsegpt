-- Undo of 20261225_records_27_pulled_results.sql: the lines it added go, the pulled ones stay in raw. Before the undo of records_26.
begin;
set local statement_timeout = 0;
select cron.unschedule('horsegpt-new-results');
do $do$
declare b text; refs text[] := array(select distinct run ->> 'source_event_id' from records.pull_lines where added_at is not null); first_add timestamptz := (select min(added_at) from records.pull_lines);
begin
  for b in select body from records.fn_before where fn like '27 %' loop execute b; end loop;
  create temp table touched on commit drop as select distinct k.kind, k.k from records.pull_lines l
    cross join lateral (values ('rider', l.run ->> 'rider_key'), ('horse', l.run ->> 'horse_key')) k(kind, k) where l.added_at is not null and k.k is not null;
  create temp table mine on commit drop as select c.* from records.name_counts c join touched t on (t.kind, t.k) = (c.kind, c.name_key) where c.counted_at >= first_add;
  delete from barrel_db.results r using records.pull_lines l where l.added_at is not null and r.row_uuid = l.run_uuid;
  perform records.recount_touched();
  -- the lists say again what they said before our first count; names only these lines carried go
  delete from barrel_db.riders p using mine c where c.kind = 'rider' and c.old is null and p.rider_key = c.name_key;
  delete from barrel_db.horses h using mine c where c.kind = 'horse' and c.old is null and h.horse_key = c.name_key;
  update barrel_db.riders p set results = o.results, horses = o.horses, sources = o.sources, usd_won = o.usd_won, hometown = o.hometown
    from mine c cross join lateral jsonb_populate_record(null::barrel_db.riders, c.old) o where c.kind = 'rider' and p.rider_key = c.name_key;
  update barrel_db.horses h set results = o.results, riders = o.riders, sources = o.sources, usd_won = o.usd_won, first_date = o.first_date, last_date = o.last_date
    from mine c cross join lateral jsonb_populate_record(null::barrel_db.horses, c.old) o where c.kind = 'horse' and h.horse_key = c.name_key;
  delete from records.name_counts n using mine c where (n.kind, n.name_key) = (c.kind, c.name_key);
  perform horsegpt_read.count_events(refs);
end $do$;
create temp table pulled_said on commit drop as select platform, event_ref from records.pull_shows;
delete from records.fn_before where fn like '27 %';
drop function records.add_pulled(), records.recount_touched(), records.pulled_wpra(), records.pulled_sgp(), records.pulled_barrelentrypro(), records.pulled_apra(),
  records.seconds_of(text), records.slug_of(text), records.pays_only(text);
drop table records.pull_lines, records.pull_shows, records.pull_readers;
select records.read_classes();
select horsegpt_read.names_events();
-- pages that stood only on what these lines said
delete from horsegpt_read.ent_event e using pulled_said s where not e.made and (e.platform, e.event_ref) = (s.platform, s.event_ref)
  and (not exists (select 1 from barrel_db.results r where r.source_event_id = e.event_ref)
    or e.wpra_id is null and not exists (select 1 from horsegpt_read.event_facts f where (f.platform, f.event_ref) = (e.platform, e.event_ref)));
commit;
