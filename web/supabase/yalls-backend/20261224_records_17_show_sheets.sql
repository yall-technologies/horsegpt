-- Show sheets read right. 25 result sheets of the Australian Quarter Horse shows were loaded one or two columns off: the registration number
-- as the horse, the horse as the rider, "results" as the class, a file name as the event. scripts/loads/show_sheets reads each PDF again by
-- its own column headings into raw.show_sheet_lines. records.apply_show_sheets() puts the right placings in and sets the wrong ones aside
-- (status rejected, nothing deleted); a horse that was called by its number leads to the horse with that number. records.undo_show_sheets()
-- turns all of it back. A sheet is swapped only when enough of its lines were read (pipeline.settings sheet_min_pct).
-- Runs after 20261224_records_16_swap_check.sql, inside one transaction. Undo: UNDO_20261224_records_17_show_sheets.sql.
set local statement_timeout = 0;

create table raw.show_sheets (source_url text primary key, platform text not null, event_name text not null, start_date date, end_date date, year integer,
  venue text, city text, state text, same_as text references raw.show_sheets, pulled_at timestamptz not null default now());
create table raw.show_sheet_lines (source_url text not null references raw.show_sheets, line integer not null, part integer not null, class_key text not null,
  class_no text, class_name text, entries integer, judge text, place integer, place_raw text, draw text, horse text, reg_no text, owner text, rider text,
  score numeric, time_sec numeric, pulled_at timestamptz not null default now(), primary key (source_url, line, part));
comment on column raw.show_sheets.same_as is 'The same sheet published under a second address. Its placings are not shown twice.';
create table records.sheet_changes (id bigint generated always as identity primary key, kind text not null check (kind in ('result', 'horse', 'person', 'event')),
  row_id bigint not null, was jsonb not null, unique (kind, row_id));
comment on table records.sheet_changes is 'How each result, horse, person and event stood before a show sheet was read right; was is empty for one that is new.';
do $do$ declare t text; begin
  foreach t in array array['raw.show_sheets', 'raw.show_sheet_lines', 'records.sheet_changes'] loop
    execute format('alter table %s enable row level security', t); execute format('revoke all on %s from public, anon, authenticated', t);
  end loop;
end $do$;
insert into pipeline.settings (key, value, note) values ('sheet_min_pct', 75, 'a sheet read again replaces what is held only when it has at least this percent as many placings');

create function records.plain_name(p text) returns text language sql immutable set search_path to '' as $f$
  select nullif(btrim(regexp_replace(lower(p), '[^[:alnum:]]+', ' ', 'g')), '') $f$;

create function records.apply_show_sheets() returns table (sheet text, held bigint, read bigint, swapped boolean) language plpgsql security definer set search_path to '' as $f$
declare least numeric := (select value from pipeline.settings where key = 'sheet_min_pct');
begin
  create temp table t_sheet on commit drop as
    select s.*, e.event_id, e.source_id, e.held, (select count(*) from raw.show_sheet_lines l where l.source_url = s.source_url) lines
    from raw.show_sheets s join (select r.source_url, min(r.event_id) event_id, min(r.source_id) source_id, count(*) held from equine_db.results r
      where r.source_url in (select x.source_url from raw.show_sheets x) and r.status::text <> 'rejected' and r.source_row_key not like 'sheet:%' group by 1) e using (source_url);
  return query select s.source_url, s.held, s.lines, s.same_as is not null or 100.0 * s.lines / s.held >= least from t_sheet s order by 1;
  delete from t_sheet s where s.same_as is null and 100.0 * s.lines / s.held < least;

  -- one horse per registration number, or per registered name where the sheet prints no number: a registry gives a name once.
  -- Two names on one number are one horse only when they start or end alike (a misspelling); otherwise one of the numbers is a misprint
  create temp table t_line on commit drop as
    select l.*, s.platform, s.event_id, s.source_id, records.plain_name(l.horse) hn, replace(records.plain_name(l.horse), ' ', '') hk, null::text key, null::bigint horse_id, null::bigint class_id
    from raw.show_sheet_lines l join t_sheet s using (source_url) where s.same_as is null;
  update t_line l set key = 'name ' || l.hk where l.hk is not null;
  update t_line l set key = k.reg_no from (select s.platform, replace(records.plain_name(b.horse), ' ', '') hk, mode() within group (order by b.reg_no) reg_no
    from raw.show_sheet_lines b join raw.show_sheets s using (source_url) where b.reg_no is not null and b.horse is not null group by 1, 2) k where k.platform = l.platform and k.hk = l.hk;
  update t_line l set key = 'name ' || l.hk from (select platform, key, mode() within group (order by hk) hk from t_line where key not like 'name %' group by 1, 2) m
    where m.platform = l.platform and m.key = l.key and left(m.hk, 5) <> left(l.hk, 5) and right(m.hk, 5) <> right(l.hk, 5);
  analyze t_line;
  create temp table t_horse on commit drop as
    select platform, key, mode() within group (order by horse) as name, max(reg_no) filter (where reg_no = key) reg_no, null::bigint id from t_line where key is not null group by 1, 2;
  analyze t_horse;
  update t_horse t set id = h.id from equine_db.horses h where h.registry = t.platform and h.merged_into is null and h.status::text <> 'rejected'
    and case when t.reg_no is not null and h.reg_no is not null then h.reg_no = t.reg_no else replace(h.name_norm, ' ', '') = replace(records.plain_name(t.name), ' ', '') end;
  with made as (insert into equine_db.horses (name, name_norm, registry, reg_no)
      select t.name, records.plain_name(t.name), t.platform, t.reg_no from t_horse t where t.id is null returning id, registry, coalesce(reg_no, 'name ' || replace(name_norm, ' ', '')) key),
    told as (insert into records.sheet_changes (kind, row_id, was) select 'horse', m.id, '{}' from made m)
  update t_horse t set id = m.id from made m where m.registry = t.platform and m.key = t.key;
  update t_line l set horse_id = t.id from t_horse t where t.platform = l.platform and t.key = l.key;

  create temp table t_person on commit drop as
    select n.name_norm, min(n.name) as name, (select min(p.id) from equine_db.people p where p.name_norm = n.name_norm and p.merged_into is null and p.status::text <> 'rejected') id
    from (select records.plain_name(x) name_norm, x as name from t_line l, unnest(array[l.rider, l.owner]) x where records.plain_name(x) is not null) n group by 1;
  with made as (insert into equine_db.people (display_name, name_norm) select t.name, t.name_norm from t_person t where t.id is null returning id, name_norm),
    told as (insert into records.sheet_changes (kind, row_id, was) select 'person', m.id, '{}' from made m)
  update t_person t set id = m.id from made m where m.name_norm = t.name_norm;

  with made as (insert into equine_db.event_classes (event_id, class_name_raw, entries, discipline_id, extra)
      select l.event_id, l.class_name, max(l.entries), (select d.id from equine_db.disciplines d where l.class_name ~* ('\m(' || replace(regexp_replace(d.name, ' *\(.*\)', ''), ' / ', '|') || ')')
        order by length(d.name) desc limit 1), jsonb_strip_nulls(jsonb_build_object('class_no', l.class_no, 'judge', max(l.judge), 'sheet_class', l.class_key))
      from t_line l group by l.event_id, l.class_name, l.class_no, l.class_key returning id, event_id, extra->>'sheet_class' class_key)
  update t_line l set class_id = m.id from made m where m.event_id = l.event_id and m.class_key = l.class_key;

  insert into records.sheet_changes (kind, row_id, was) select 'result', r.id, jsonb_build_object('status', r.status) from equine_db.results r
    where r.source_url in (select s.source_url from t_sheet s) and r.status::text <> 'rejected' and r.source_row_key not like 'sheet:%';
  update equine_db.results r set status = 'rejected' from records.sheet_changes c where c.kind = 'result' and c.row_id = r.id and c.was <> '{}' and r.status::text <> 'rejected';
  with made as (insert into equine_db.results (source_row_key, event_id, event_class_id, discipline_id, horse_id, rider_id, owner_id, horse_name_raw, rider_name_raw, owner_name_raw,
      place, place_raw, score, time_sec, source_id, source_url, extra)
    select format('sheet:%s:%s:%s', md5(l.source_url), l.line, l.part), l.event_id, l.class_id, coalesce(c.discipline_id, 'other'), l.horse_id, rp.id, op.id, l.horse, l.rider, l.owner,
      nullif(l.place, 0), nullif(l.place_raw, '0'), l.score, l.time_sec, l.source_id, l.source_url,
      jsonb_strip_nulls(jsonb_build_object('platform', l.platform, 'class', l.class_name, 'class_no', l.class_no, 'reg_no', l.reg_no, 'draw', l.draw))
    from t_line l left join equine_db.event_classes c on c.id = l.class_id left join t_person rp on rp.name_norm = records.plain_name(l.rider) left join t_person op on op.name_norm = records.plain_name(l.owner)
    returning id)
  insert into records.sheet_changes (kind, row_id, was) select 'result', m.id, '{}' from made m;

  -- horses and people that stood only on the wrong lines: a number leads to its horse, the rest is set aside
  create temp table t_left on commit drop as
    select distinct x.kind, x.id from records.sheet_changes c join equine_db.results r on r.id = c.row_id,
      lateral (values ('horse', r.horse_id), ('person', r.rider_id), ('person', r.owner_id)) x(kind, id) where c.kind = 'result' and c.was <> '{}' and x.id is not null;
  analyze t_left;
  delete from t_left t where exists (select 1 from equine_db.results r where t.kind = 'horse' and r.horse_id = t.id and r.status::text <> 'rejected')
    or t.kind = 'person' and exists (select 1 from equine_db.results r where t.id = r.rider_id and r.status::text <> 'rejected');
  delete from t_left t where t.kind = 'person' and t.id in (select x.id from equine_db.results r, lateral (values (r.owner_id), (r.breeder_id), (r.trainer_id)) x(id)
    where r.status::text <> 'rejected' and x.id is not null);
  delete from t_left t using records.sheet_changes c where c.kind = t.kind and c.row_id = t.id;
  insert into records.sheet_changes (kind, row_id, was)
    select t.kind, t.id, jsonb_build_object('status', h.status, 'merged_into', h.merged_into) from t_left t join equine_db.horses h on t.kind = 'horse' and h.id = t.id
    union all select t.kind, t.id, jsonb_build_object('status', p.status, 'merged_into', p.merged_into) from t_left t join equine_db.people p on t.kind = 'person' and p.id = t.id;
  update equine_db.horses h set status = 'rejected', merged_into = coalesce(h.merged_into, (select min(n.id) from equine_db.horses n where n.reg_no is not null and n.id <> h.id
      and records.reg_key(n.reg_no) = records.reg_key(h.name) and n.registry in (select s.platform from t_sheet s)))
    from t_left t where t.kind = 'horse' and t.id = h.id;
  update equine_db.people p set status = 'rejected' from t_left t where t.kind = 'person' and t.id = p.id;

  insert into records.sheet_changes (kind, row_id, was) select 'event', e.id, to_jsonb(e) from equine_db.events e join t_sheet s on s.event_id = e.id on conflict do nothing;
  update equine_db.events e set name = s.event_name, start_date = s.start_date, end_date = s.end_date, year = s.year, venue = s.venue, city = s.city, state = s.state, source_url = s.source_url,
    status = case when s.same_as is not null then 'rejected' else e.status end,
    discipline_ids = coalesce((select array_agg(distinct r.discipline_id) from equine_db.results r where r.event_id = e.id and r.status::text <> 'rejected'), e.discipline_ids)
    from t_sheet s where s.event_id = e.id;
end $f$;

-- Q77076, Q-77076 and "Q 77076" are one number
create function records.reg_key(p text) returns text language sql immutable set search_path to '' as $f$ select upper(regexp_replace(p, '[^[:alnum:]]', '', 'g')) $f$;

create function records.undo_show_sheets() returns integer language plpgsql security definer set search_path to '' as $f$
declare n integer;
begin
  delete from equine_db.results r using records.sheet_changes c where c.kind = 'result' and c.was = '{}' and c.row_id = r.id;
  get diagnostics n = row_count;
  delete from equine_db.event_classes k where k.extra ? 'sheet_class' and k.event_id in (select row_id from records.sheet_changes where kind = 'event');
  update equine_db.results r set status = (c.was->>'status')::equine_db.row_status from records.sheet_changes c where c.kind = 'result' and c.was <> '{}' and c.row_id = r.id;
  update equine_db.horses h set status = (c.was->>'status')::equine_db.row_status, merged_into = (c.was->>'merged_into')::bigint from records.sheet_changes c where c.kind = 'horse' and c.was <> '{}' and c.row_id = h.id;
  update equine_db.people p set status = (c.was->>'status')::equine_db.row_status, merged_into = (c.was->>'merged_into')::bigint from records.sheet_changes c where c.kind = 'person' and c.was <> '{}' and c.row_id = p.id;
  -- a horse or person made here stays when a run from elsewhere has used it since
  delete from equine_db.horses h using records.sheet_changes c where c.kind = 'horse' and c.was = '{}' and c.row_id = h.id and not exists (select 1 from equine_db.results r where r.horse_id = h.id);
  delete from equine_db.people p using records.sheet_changes c where c.kind = 'person' and c.was = '{}' and c.row_id = p.id
    and p.id not in (select x.id from equine_db.results r, lateral (values (r.rider_id), (r.owner_id), (r.breeder_id), (r.trainer_id)) x(id) where x.id is not null);
  update equine_db.events e set (name, start_date, end_date, year, venue, city, state, source_url, status, discipline_ids) =
    (select o.name, o.start_date, o.end_date, o.year, o.venue, o.city, o.state, o.source_url, o.status, o.discipline_ids from jsonb_populate_record(null::equine_db.events, c.was) o)
    from records.sheet_changes c where c.kind = 'event' and c.row_id = e.id;
  delete from records.sheet_changes;
  return n;
end $f$;
revoke all on function records.apply_show_sheets(), records.undo_show_sheets(), records.plain_name(text), records.reg_key(text) from public, anon, authenticated;

-- readers: what is set aside is not found by name, and does not count on its event
do $do$ begin
  perform records.edit_fn('public.horsegpt_results_find(text,text)', array[
    array['not horsegpt_read.names_no_horse(h.name) and h.merged_into is null', 'not horsegpt_read.names_no_horse(h.name) and h.merged_into is null and h.status::text <> ''rejected'''],
    array['not horsegpt_read.names_no_person(p.display_name) and p.merged_into is null', 'not horsegpt_read.names_no_person(p.display_name) and p.merged_into is null and p.status::text <> ''rejected''']], '17');
  perform records.edit_fn('public.horsegpt_event_get(text,text,text)', array[
    array['equine_db.results r where r.event_id = e.id)', 'equine_db.results r where r.event_id = e.id and r.status::text <> ''rejected'')']], '17');
end $do$;
