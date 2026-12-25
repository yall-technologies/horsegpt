-- Whole result lines saved as the rider's name, taken apart. The WPRA page prints a rider out of the money as one line, name, time and pay
-- together, and all of it was saved as the name, so the run hung on a person who does not exist and the time was lost. Other sources put a
-- member number, a chapter, a birthday or an email in front of or behind the name.
-- records.line_rules says how each such line reads; records.plan_line_fixes() lists the change next to the page fixes (records.run_fixes, source
-- 'line'), and records.apply_run_fixes('line') and records.undo_run_fixes('line') make it and take it back. A line no rule reads is left alone.
-- This file only builds them. Runs after 20261224_records_9_pages.sql, inside one transaction. Undo: UNDO_20261224_records_12_lines.sql.

alter table records.run_fixes drop constraint run_fixes_how_check, add constraint run_fixes_how_check
  check (how in ('same row', 'only match', 'first name only', 'horse was the rider', 'columns were off', 'whole line was the rider'));

create table records.line_rules (
  id text primary key, step integer not null unique, platforms text[] not null, pattern text not null, parts text[] not null, note text not null,
  is_on boolean not null default true, row_uuid uuid not null default gen_random_uuid() unique,
  check (parts <@ array['rider', 'horse', 'seconds', 'money', 'points', 'member']));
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

create function records.plan_line_fixes() returns integer language plpgsql security definer set search_path to '' as $f$
declare n integer;
begin
  delete from records.run_fixes where source = 'line' and applied_at is null;
  insert into records.run_fixes (run_uuid, source, page_id, seq, how, old, new)
  select row_uuid, 'line', id, coalesce((select max(f.seq) from records.run_fixes f where f.source = 'line' and f.page_id = id), 0)
      + row_number() over (partition by id order by row_uuid), 'whole line was the rider', d.was, d.is_now
  from (select distinct on (r.row_uuid) r, r.row_uuid, l.id, l.parts, coalesce(m.said, '{}') said
    from barrel_db.results r join records.line_rules l on l.is_on and r.source_platform = any(l.platforms)
    cross join lateral regexp_match(btrim(r.rider_name), l.pattern) m(said)
    where r.rider_name ~ '[0-9]' and m.said is not null and not exists (select 1 from records.run_fixes f where f.run_uuid = r.row_uuid)
    order by r.row_uuid, l.step) x
  cross join lateral (select nullif(string_agg(regexp_replace(btrim(v), '\s+', ' ', 'g'), ' ' order by o) filter (where part = 'rider'), '') rider,
      max(v) filter (where part = 'horse') horse, max(v) filter (where part = 'member') member, max(v) filter (where part = 'seconds') t,
      max(replace(v, ',', '')::numeric) filter (where part = 'money') pay, max(v::numeric) filter (where part = 'points') pts
    from unnest(x.said, x.parts) with ordinality u(v, part, o)) p
  cross join lateral (select jsonb_build_object('rider_name', (x.r).rider_name, 'rider_key', (x.r).rider_key, 'horse_name', (x.r).horse_name,
        'horse_key', (x.r).horse_key, 'time_sec', (x.r).time_sec, 'time_raw', (x.r).time_raw, 'payout', (x.r).payout, 'points', (x.r).points,
        'rider_member_id', (x.r).rider_member_id) old,
      -- what we already hold beside the name stays; the line only fills what is empty. A nought is no time and no pay
      jsonb_build_object('rider_name', p.rider, 'rider_key', records.barrel_key(p.rider), 'horse_name', coalesce((x.r).horse_name, p.horse),
        'horse_key', case when (x.r).horse_name is null then records.barrel_key(p.horse) else (x.r).horse_key end,
        'time_sec', coalesce((x.r).time_sec, case when p.t ~ '^[0-9]+\.?[0-9]*$' then nullif(p.t::numeric, 0) end), 'time_raw', coalesce((x.r).time_raw, p.t),
        'payout', coalesce((x.r).payout, nullif(p.pay, 0)), 'points', coalesce((x.r).points, p.pts),
        'rider_member_id', coalesce((x.r).rider_member_id, p.member)) fixed) v
  cross join lateral (select jsonb_object_agg(key, a.value) was, jsonb_object_agg(key, b.value) is_now
    from jsonb_each(old) a join jsonb_each(fixed) b using (key) where a.value <> b.value) d;
  get diagnostics n = row_count;
  return n;
end $f$;
revoke all on function records.plan_line_fixes() from public, anon, authenticated;
