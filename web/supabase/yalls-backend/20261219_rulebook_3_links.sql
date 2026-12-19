-- Rulebook, part 3: tag every event with who sanctioned, organized and produced it, and every horse with the
-- incentive programs it was nominated to, enrolled in or paid by. Safe to rerun; only adds.
-- Undo: UNDO_20261219_rulebook.sql.

-- One mention source (rulebook.mention_sources): read its names, match them to orgs by alias, add suggested
-- orgs for names never seen before, learn producer ids as aliases, and write the links.
create or replace function rulebook.refresh_mentions(p_source text) returns jsonb language plpgsql as $$
declare
  m rulebook.mention_sources; sch text := split_part(p_source, '.', 1); tbl text := split_part(p_source, '.', 2);
  splitter text := rulebook.setting('split_pattern') #>> '{}'; src text; subj text; parts text[] := '{}';
  pid text; n_new int; n_alias int; n_links int;
begin
  select * into m from rulebook.mention_sources where source_table = p_source and active;
  if not found then raise exception 'not a mention source: %', p_source; end if;
  src := format('%I.%I s', sch, tbl);
  subj := format('s.%I', m.row_key);
  if m.event_thing_home is not null then
    src := src || format(' left join ident.things t on t.home_table = %L and t.home_key = s.%I::text',
                         m.event_thing_home, m.event_thing_key);
    subj := format('coalesce(t.thing_uuid, s.%I)', m.row_key);
  end if;
  pid := case when m.producer_id_column is null then 'null::text'
              else format('nullif(s.%I::text, '''')', m.producer_id_column) end;
  if m.organizer_column is not null then
    parts := parts || format('select %s, %s, btrim(x), ''organizer'', %s from %s cross join lateral
      regexp_split_to_table(%s, %L) x where coalesce(%s, '''') <> ''''', subj, '%T', pid, src,
      'cast(s.' || quote_ident(m.organizer_column) || ' as text)', splitter, 's.' || quote_ident(m.organizer_column));
  end if;
  if m.association_column is not null then
    parts := parts || format('select %s, %s, btrim(x), ''association'', null::text from %s cross join lateral
      regexp_split_to_table(%s, %L) x where coalesce(%s, '''') <> ''''', subj, '%T', src,
      's.' || m.association_column, splitter, 's.' || m.association_column);
  end if;
  if m.producer_column is not null then
    parts := parts || format('select %s, %s, btrim(s.%I::text), ''producer'', null::text from %s
      where coalesce(s.%I::text, '''') <> ''''', subj, '%T', m.producer_column, src, m.producer_column);
  end if;
  if m.prefix_column is not null then
    parts := parts || format('select %s, %s, split_part(s.%I::text, '':'', 1), ''prefix'', null::text from %s',
                             subj, '%T', m.prefix_column, src);
  end if;
  create temp table if not exists _mention (subject uuid, subject_table text, raw text, role text, pid text,
                                            k text, org uuid, score numeric) on commit drop;
  truncate _mention;
  execute 'insert into _mention (subject, subject_table, raw, role, pid) '
    || replace(array_to_string(parts, ' union all '), '%T',
               case when m.event_thing_home is null then quote_literal(p_source)
                    else format('case when t.thing_uuid is null then %L else ''ident.things'' end', p_source) end);
  update _mention set k = rulebook.norm(raw);
  delete from _mention where k is null or length(k) < 2;

  -- Names never seen: suggested orgs (prefixes like "wiki" are ids, not names, so they never make orgs).
  with fresh as (
    select k, min(raw) as raw, bool_or(role = 'producer') as as_producer, bool_or(role = 'association') as as_assoc
    from _mention mm where role <> 'prefix'
      and not exists (select 1 from rulebook.aliases a where a.target_kind = 'org' and a.alias_norm = mm.k)
    group by k),
  made as (
    insert into rulebook.orgs (kind, name, status, kind_score, origin)
    select rulebook.org_kind(raw, case when as_producer then 'producer' when as_assoc then 'association' else 'unknown' end),
           raw, 'suggested', rulebook.num('score.new_org'), p_source from fresh returning thing_uuid, name)
  insert into rulebook.aliases (alias_norm, target_kind, thing_uuid, alias_raw, method, score)
  select rulebook.norm(name), 'org', thing_uuid, name, 'first seen on ' || p_source, rulebook.num('score.new_org')
  from made on conflict do nothing;
  get diagnostics n_new = row_count;

  update _mention mm set org = a.thing_uuid, score = a.score
  from (select distinct on (alias_norm) alias_norm, thing_uuid, score from rulebook.aliases
        where target_kind = 'org' order by alias_norm, score desc, created_at) a
  where a.alias_norm = mm.k;

  -- A producer id on a row with exactly one organizer name is another name for that organizer.
  insert into rulebook.aliases (alias_norm, target_kind, thing_uuid, alias_raw, method, score)
  select distinct rulebook.norm(replace(mm.pid, '-', ' ')), 'org', mm.org, mm.pid, 'producer id on ' || p_source,
         rulebook.num('score.name_token')
  from _mention mm where mm.pid is not null and mm.org is not null and mm.role = 'organizer'
    and (select count(*) from _mention o where o.subject = mm.subject and o.role = 'organizer') = 1
    and rulebook.norm(replace(mm.pid, '-', ' ')) is not null
  on conflict do nothing;
  get diagnostics n_alias = row_count;

  insert into rulebook.links (subject_uuid, subject_table, rel, object_uuid, score, method, evidence)
  select distinct on (mm.subject, r.rel, mm.org) mm.subject, mm.subject_table, r.rel, mm.org,
         least(mm.score, case when o.status = 'confirmed' then 1 else o.kind_score end), 'named on ' || p_source, mm.raw
  from _mention mm join rulebook.orgs o on o.thing_uuid = mm.org
  cross join lateral (select case when mm.role = 'producer' or o.kind = 'producer' then 'produced_by'
                                  when o.kind = 'association' then 'sanctioned_by' else 'organized_by' end as rel) r
  where o.status <> 'rejected'
  order by mm.subject, r.rel, mm.org, mm.score desc
  on conflict do nothing;
  get diagnostics n_links = row_count;
  perform rulebook.register_things();
  return jsonb_build_object('source', p_source, 'names', (select count(*) from _mention), 'new_orgs', n_new,
                            'id_aliases', n_alias, 'links_added', n_links,
                            'unmatched', (select count(*) from _mention where org is null and role <> 'prefix'));
end $$;

-- Reads the next mention source that is due and returns how many are still due, so a caller can repeat it
-- until 0 and each source stays its own statement (each under the 2 minute statement limit).
create or replace function rulebook.refresh_next_mention() returns integer language plpgsql as $$
declare src text; cutoff timestamptz := now() - make_interval(mins => rulebook.num('mentions.every_minutes')::int);
begin
  select source_table into src from rulebook.mention_sources
  where active and (last_refreshed_at is null or last_refreshed_at < cutoff) order by rank limit 1;
  if src is null then return 0; end if;
  update rulebook.mention_sources set last_result = rulebook.refresh_mentions(src), last_refreshed_at = now()
  where source_table = src;
  return (select count(*) from rulebook.mention_sources
          where active and (last_refreshed_at is null or last_refreshed_at < cutoff))::int;
end $$;

-- Events whose id comes from an association's own system belong to it (rulebook.system_orgs).
create or replace function rulebook.refresh_system_events() returns integer language plpgsql as $$
declare n int;
begin
  insert into rulebook.links (subject_uuid, subject_table, rel, object_uuid, score, method, evidence)
  select s.thing_uuid, 'ident.things', 'sanctioned_by', al.thing_uuid, 1, 'event id from the association''s system',
         so.system || ':' || s.source_key
  from rulebook.system_orgs so
  join lateral (select a.thing_uuid from rulebook.aliases a where a.target_kind = 'org'
                and a.alias_norm = rulebook.norm(so.org_abbrev) order by a.score desc limit 1) al on true
  join ident.source_ids s on s.kind = 'event' and s.system = so.system
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- Horses to programs: nominated foals, enrolled stallions and paid horses from the barrel tables. Their
-- horse keys are names, so a link is made only when exactly one horse has that name key (a clue, scored
-- below the auto-link line until reviewed).
create or replace function rulebook.refresh_horses() returns jsonb language plpgsql as $$
declare n_links int; n_enrolled int;
begin
  create temp table if not exists _hk on commit drop as
    select regexp_replace(lower(source_key), '[^a-z0-9]', '', 'g') as k, min(thing_uuid::text)::uuid as thing,
           count(distinct thing_uuid) as n
    from ident.source_ids where kind = 'horse' and system = 'barrel' group by 1;
  create temp table if not exists _pk on commit drop as
    select distinct on (alias_norm) alias_norm, thing_uuid from rulebook.aliases
    where target_kind = 'program' order by alias_norm, score desc;
  insert into rulebook.links (subject_uuid, subject_table, rel, object_uuid, score, method, evidence, season)
  select hk.thing, 'ident.things',
         case h.kind when 'nominated_foal' then 'nominated_to' when 'enrolled_stallion' then 'enrolled_in' else 'paid_in' end,
         pk.thing_uuid, rulebook.num('score.horse_name_key'), 'barrel horse name key', h.horse_key || ' x' || h.n,
         case when h.y0 is null then '' when h.y1 is null or h.y1 = h.y0 then h.y0 else h.y0 || '-' || h.y1 end
  from barrel_db.horse_incentive_links h
  join _hk hk on hk.k = regexp_replace(lower(h.horse_key), '[^a-z0-9]', '', 'g') and hk.n = 1
  join _pk pk on pk.alias_norm = rulebook.norm(h.program)
  on conflict do nothing;
  get diagnostics n_links = row_count;
  insert into rulebook.links (subject_uuid, subject_table, rel, object_uuid, score, method, evidence, season)
  select hk.thing, 'ident.things', 'enrolled_in', p.thing_uuid, rulebook.num('score.horse_name_key'),
         'stallion enrollment name', e.stallion || ' ' || coalesce(e.status, ''), coalesce(e.year, '')
  from barrel_db.incentive_stallion_enrollments e
  join rulebook.programs p on p.barrel_slug = e.program_slug
  join _hk hk on hk.k = regexp_replace(lower(e.stallion), '[^a-z0-9]', '', 'g') and hk.n = 1
  on conflict do nothing;
  get diagnostics n_enrolled = row_count;
  return jsonb_build_object('horse_program_links', n_links, 'stallion_enrollment_links', n_enrolled,
    'horse_rows_without_one_match', (select count(*) from barrel_db.horse_incentive_links h
      where not exists (select 1 from _hk where k = regexp_replace(lower(h.horse_key), '[^a-z0-9]', '', 'g') and n = 1)));
end $$;
