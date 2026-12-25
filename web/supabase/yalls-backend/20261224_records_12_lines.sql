-- Whole result lines saved as the rider's name, taken apart. The WPRA page prints a rider out of the money as one line, name, time and pay
-- together, and all of it was saved as the name, so the run hung on a person who does not exist and the time was lost. Other sources put a
-- member number, a chapter, a birthday or an email in front of or behind the name. Horse, place and class columns held two things at once too.
-- records.line_rules says how each such line reads; records.plan_line_fixes() lists the change next to the page fixes (records.run_fixes, source
-- 'line'), and records.apply_run_fixes('line') and records.undo_run_fixes('line') make it and take it back. A line no rule reads is left alone.
-- This file only builds them. Runs after 20261224_records_9_pages.sql, inside one transaction. Undo: UNDO_20261224_records_12_lines.sql.

alter table records.run_fixes drop constraint run_fixes_how_check, add constraint run_fixes_how_check
  check (how in ('same row', 'only match', 'first name only', 'horse was the rider', 'columns were off', 'two things in one column'));

create table records.line_rules (
  id text primary key, step integer not null unique, reads text not null default 'rider' check (reads in ('rider', 'horse', 'place', 'place | rider', 'class')),
  platforms text[] not null, pattern text not null, parts text[] not null, note text not null,
  is_on boolean not null default true, row_uuid uuid not null default gen_random_uuid() unique,
  check (parts <@ array['rider', 'horse', 'seconds', 'money', 'points', 'member', 'place', 'draw', 'division', 'hometown', 'class']));
comment on column records.line_rules.reads is 'The column the pattern reads. Its value is replaced by what the pattern finds; any other column is only filled when empty.';
comment on column records.line_rules.parts is 'What each bracket of the pattern is, in order. Two brackets called rider are first and last name. None: the line holds no name.';
alter table records.line_rules enable row level security;
revoke all on records.line_rules from public, anon, authenticated;

insert into records.line_rules (step, id, platforms, pattern, parts, note) values
  (10, 'dashes', '{WPRA,NextGen}', '^--\s+(.+?)(?:\s+"([^"]+)")?\s+-\s+([0-9.,]+)\s*-\s*\$([0-9,.]+)(?:\s*\([0-9.]+\))?$', '{rider,horse,seconds,money}',
    'name, sometimes the horse in quotes, time, pay'),
  (20, 'birthday_and_email', '{SGP}', '^(.+?) \d+/\d+/\d+ BBR (\d+) \S+@\S+$', '{rider,member}', 'name, birthday, BBR number, email'),
  (30, 'member_first', '{NBHA}', '^(\d{3,6}) ([[:alpha:]].*)$', '{member,rider}', 'NBHA member number, name'),
  (40, 'chapter_and_member', '{IBRA}', '^(?:C )?[[:alpha:]]{2}[O0-9]{2,3}[ |]+(\d{3,7}) +([[:alpha:]]{2}[[:alpha:] .''-]+)$', '{member,rider}', 'state chapter, member number, name'),
  (50, 'chapter', '{IBRA}', '^(?:C )?[[:alpha:]]{2}[O0-9]{2,3}[ |]+([[:alpha:]]{2}[[:alpha:] .''-]+)$', '{rider}', 'state chapter, name'),
  (55, 'letter_and_number', '{IBRA}', '^[[:alpha:]]\d{5} ([[:alpha:]]{2}[[:alpha:] .''-]+)$', '{rider}', 'an entry number, name'),
  (60, 'state_between', '{"SportEntry (Elite Youth Rodeo Association)"}', '^([^0-9]+?) +(?:X|NM)\d +(.+)$', '{rider,rider}', 'first name, code, last name'),
  (70, 'horse_and_points', '{wpra.com_archive}', '^([^,0-9]+), *([^,]+), *([0-9.]+) po[a-z]+$', '{rider,horse,points}', 'name, horse, points'),
  (80, 'name_and_time', '{wpra.com_archive}', '^([^,0-9]+?) *,+ *(\d{2}\.\d+)(?: seconds)?$', '{rider,seconds}', 'name, time'),
  (90, 'exhibition_number', '{NextGen}', '^EXH \d+ (.+)$', '{rider}', 'exhibition number, name'),
  (100, 'number_first', '{SaddleBook,"SGP Brasil"}', '^\d+ ([[:alpha:]]{2,} [^0-9]+)$', '{rider}', 'back number or identity number, name'),
  (110, 'number_last', '{SGP,"SGP Brasil",SaddleBook,NextGen}', '^([[:alpha:].]+ [^0-9]*[[:alpha:].])[ -]+[0-9/]+$', '{rider}', 'name, then an entry, season, phone or birthday number'),
  (120, 'no_name', '{"SGP Brasil",SGP}', '^\d{6,}$', '{}', 'only a number: no name was given');

insert into records.line_rules (step, id, reads, platforms, pattern, parts, note) values
  (200, 'horse_and_money', 'horse', '{NBHA}', '^(.*[^ $]) *\$ *([0-9][0-9,]*\.?[0-9]*)?$', '{horse,money}', 'horse, a dollar sign, sometimes the pay'),
  (210, 'place_draw_and_name', 'place | rider', '{BFA}', '^(\d+) (\d+) ([^0-9|]+) \| ([A-Z][a-z].*? [A-Z]{2})(?: (.+))?$', '{place,draw,rider,hometown,horse}', 'place, draw, name; town, state, horse'),
  (220, 'place_and_draw', 'place', '{BFA}', '^(\d+) (\d+)$', '{place,draw}', 'place, draw'),
  (230, 'points_as_place', 'place', '{SaddleBook}', '^([0-9.]+) pts$', '{points}', 'points, not a place'),
  (240, 'place_and_division', 'place', '{NextGen}', '^(\d+)-(\d+D)$', '{place,division}', 'place in a division'),
  (250, 'heading_as_class', 'class', '{IBRA}', '^(?:.*\W)?(?:rider|horse)\W+(?:\w+\W+)?time\W+class.*$', '{}', 'the column headings of the page, not a class');

create function records.plan_line_fixes() returns integer language plpgsql security definer set search_path to '' as $f$
declare n integer;
begin
  delete from records.run_fixes where source = 'line' and applied_at is null;
  insert into records.run_fixes (run_uuid, source, page_id, seq, how, old, new)
  with hit as (select distinct on (r.row_uuid, l.reads) r.row_uuid, l.reads, l.id, l.step, l.parts, m.said
    from barrel_db.results r join records.line_rules l on l.is_on and r.source_platform = any(l.platforms)
    cross join lateral (select btrim(case l.reads when 'rider' then case when r.rider_name ~ '[0-9]' then r.rider_name end
      when 'horse' then case when r.horse_name ~ '[$]' then r.horse_name end when 'class' then lower(r.class_name)
      when 'place' then case when r.place !~ '^\d*$' then r.place end else case when r.place !~ '^\d*$' then r.place || ' | ' || r.rider_name end end) line) x
    cross join lateral regexp_match(x.line, l.pattern) m(said)
    where m.said is not null and not exists (select 1 from records.run_fixes f where f.run_uuid = r.row_uuid)
    order by r.row_uuid, l.reads, l.step),
  -- what each run says, over all the rules that read it; a column that was read and said nothing is emptied
  said as (select h.row_uuid, min(h.step) step, string_to_array(string_agg(distinct h.reads, ' | '), ' | ') read,
      nullif(string_agg(regexp_replace(btrim(v), '\s+', ' ', 'g'), ' ' order by o) filter (where part = 'rider'), '') rider, max(v) filter (where part = 'horse') horse,
      max(v) filter (where part = 'member') member, max(v) filter (where part = 'seconds') t, max(replace(v, ',', '')::numeric) filter (where part = 'money') pay,
      max(v::numeric) filter (where part = 'points') pts, max(v) filter (where part = 'place') place, max(v) filter (where part = 'draw') draw,
      max(v) filter (where part = 'division') division, max(v) filter (where part = 'hometown') town
    from hit h left join lateral (select v, part, o from unnest(h.said, h.parts) with ordinality u(v, part, o) where part is not null) p on true
    group by h.row_uuid)
  select row_uuid, 'line', id, coalesce((select max(f.seq) from records.run_fixes f where f.source = 'line' and f.page_id = id), 0)
      + row_number() over (partition by id order by row_uuid), 'two things in one column', d.was, d.is_now
  from (select r, p.*, l.id from said p join barrel_db.results r using (row_uuid) join records.line_rules l using (step)) x
  -- what we already hold in the other columns stays; the line only fills what is empty. A nought is no time and no pay
  cross join lateral (select case when 'rider' = any(read) then x.rider else (x.r).rider_name end rider_name,
      case when 'horse' = any(read) then x.horse else coalesce((x.r).horse_name, x.horse) end horse_name) nm
  cross join lateral (select to_jsonb(x.r) old, jsonb_build_object('rider_name', nm.rider_name, 'rider_key',
        case when nm.rider_name is distinct from (x.r).rider_name then records.barrel_key(nm.rider_name) else (x.r).rider_key end,
      'horse_name', nm.horse_name, 'horse_key', case when nm.horse_name is distinct from (x.r).horse_name then records.barrel_key(nm.horse_name) else (x.r).horse_key end,
      'place', case when 'place' = any(read) then x.place else (x.r).place end, 'class_name', case when 'class' = any(read) then null else (x.r).class_name end,
      'time_sec', coalesce((x.r).time_sec, case when x.t ~ '^[0-9]+\.?[0-9]*$' then nullif(x.t::numeric, 0) end), 'time_raw', coalesce((x.r).time_raw, x.t),
      'payout', coalesce((x.r).payout, nullif(x.pay, 0)), 'points', coalesce((x.r).points, x.pts), 'division', coalesce((x.r).division, x.division),
      'draw_order', coalesce((x.r).draw_order, x.draw), 'rider_hometown', coalesce((x.r).rider_hometown, x.town),
      'rider_member_id', coalesce((x.r).rider_member_id, x.member)) fixed) v
  cross join lateral (select jsonb_object_agg(b.key, old -> b.key) was, jsonb_object_agg(b.key, b.value) is_now
    from jsonb_each(fixed) b where b.value is distinct from old -> b.key) d
  where d.is_now is not null;
  get diagnostics n = row_count;
  return n;
end $f$;
revoke all on function records.plan_line_fixes() from public, anon, authenticated;
