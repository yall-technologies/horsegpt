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

  -- the pages the page job (records_21) made for these names, and the names and totals it put on other pages: its own undo takes back only what is left in
  -- its lists, so everything else steps aside first. Links and totals that still stand are read again below
  create temp table no_runs on commit drop as select t.* from touched t where case t.kind when 'rider' then not exists (select 1 from barrel_db.results r where r.rider_key = t.k)
    else not exists (select 1 from barrel_db.results r where r.horse_key = t.k) end;
  create temp table their_pages on commit drop as select o.kind, o.slug, bool_and(n.k is not null) empty from records.on_page() o left join no_runs n on (n.kind, n.k) = (o.kind, o.name_key)
    where exists (select 1 from touched t join records.on_page() q on (q.kind, q.name_key) = (t.kind, t.k) where (q.kind, q.slug) = (o.kind, o.slug)) group by 1, 2;
  create temp table keep_changes on commit drop as select c.* from records.page_changes c left join their_pages p using (kind, slug) where p.slug is null or c.made and not (p.empty and c.at >= first_add);
  create temp table old_totals on commit drop as select c.* from records.page_changes c join their_pages p using (kind, slug) where not c.made and c.at < first_add;
  create temp table keep_names on commit drop as select x.* from records.page_names x left join no_runs n on (n.kind, n.k) = (x.kind, x.name_key) where n.k is null or x.at < first_add;
  create temp table keep_links on commit drop as select * from records.page_links where at < first_add;
  create temp table keep_adds on commit drop as select x.* from records.list_adds x left join no_runs n on (n.kind, n.k) = (x.kind, x.name_key) where n.k is null or x.at < first_add;
  delete from records.page_changes c using keep_changes k where (c.kind, c.slug) = (k.kind, k.slug);
  delete from records.page_names c using keep_names k where (c.kind, c.name_key) = (k.kind, k.name_key);
  delete from records.page_links c using keep_links k where (c.horse_slug, c.person_slug) = (k.horse_slug, k.person_slug);
  delete from records.list_adds c using keep_adds k where (c.kind, c.name_key) = (k.kind, k.name_key);
  perform records.undo_pages();
  delete from records.page_changes; delete from records.page_names; delete from records.page_links; delete from records.list_adds;
  insert into records.page_changes select * from keep_changes union all select * from old_totals;
  insert into records.page_names select * from keep_names;
  insert into records.page_links select * from keep_links;
  insert into records.list_adds select * from keep_adds;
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
