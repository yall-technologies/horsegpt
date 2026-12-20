-- Rulebook, part 3: tag every event with who sanctioned, organized and produced it, and every horse with the
-- incentive programs it was nominated to, enrolled in or paid by. Safe to rerun; only adds.
-- Undo: UNDO_20261219_rulebook.sql.

-- The split pattern for organizer fields that hold several names (settings split_pattern).
create or replace function rulebook.split_pattern() returns text language sql stable as $$
  select rulebook.setting('split_pattern') #>> '{}' $$;

-- Reads one mention source's names into rulebook.mention_work: one written-out statement per source.
create or replace function rulebook.collect_mentions(p_source text) returns integer language plpgsql as $$
begin
  delete from rulebook.mention_work;
  if p_source = 'raw.events' then
    insert into rulebook.mention_work (subject, subject_table, raw, role, pid)
    select s.row_uuid, p_source, btrim(x), 'organizer', nullif(s.producer_id, '')
    from raw.events s cross join lateral regexp_split_to_table(s.association, rulebook.split_pattern()) x
    where coalesce(s.association, '') <> '';
  elsif p_source = 'raw.tdc_events' then
    insert into rulebook.mention_work (subject, subject_table, raw, role)
    select s.row_uuid, p_source, btrim(x), 'organizer'
    from raw.tdc_events s cross join lateral regexp_split_to_table(s.association, rulebook.split_pattern()) x
    where coalesce(s.association, '') <> ''
    union all
    select s.row_uuid, p_source, btrim(s.producer), 'producer' from raw.tdc_events s where coalesce(s.producer, '') <> '';
  elsif p_source = 'raw.saddlebook_events' then
    insert into rulebook.mention_work (subject, subject_table, raw, role)
    select s.row_uuid, p_source, btrim(s.producer::text), 'producer'
    from raw.saddlebook_events s where coalesce(s.producer::text, '') <> '';
  elsif p_source = 'barrel_db.event_details' then
    insert into rulebook.mention_work (subject, subject_table, raw, role)
    select s.row_uuid, p_source, btrim(s.producer), 'producer'
    from barrel_db.event_details s where coalesce(s.producer, '') <> '';
  elsif p_source = 'roping_db.jackpot_events' then
    insert into rulebook.mention_work (subject, subject_table, raw, role)
    select s.row_uuid, p_source, btrim(x), 'association'
    from roping_db.jackpot_events s cross join lateral regexp_split_to_table(s.association, rulebook.split_pattern()) x
    where coalesce(s.association, '') <> ''
    union all
    select s.row_uuid, p_source, btrim(s.producer), 'producer'
    from roping_db.jackpot_events s where coalesce(s.producer, '') <> '';
  elsif p_source = 'equine_db.events' then
    -- The event's own UUID when it has one in ident.things; its row UUID otherwise.
    insert into rulebook.mention_work (subject, subject_table, raw, role)
    with e as (
      select coalesce(t.thing_uuid, s.row_uuid) as subject,
             case when t.thing_uuid is null then p_source else 'ident.things' end as subject_table,
             s.extra ->> 'association' as assoc, split_part(s.source_key, ':', 1) as prefix
      from equine_db.events s
      left join ident.things t on t.home_table = 'equine_db.events' and t.home_key = s.id::text)
    select subject, subject_table, btrim(x), 'association'
    from e cross join lateral regexp_split_to_table(e.assoc, rulebook.split_pattern()) x where coalesce(e.assoc, '') <> ''
    union all
    select subject, subject_table, prefix, 'prefix' from e where coalesce(prefix, '') <> '';
  else
    raise exception 'no reader written for mention source %', p_source;
  end if;
  update rulebook.mention_work set k = rulebook.norm(raw);
  delete from rulebook.mention_work where k is null or length(k) < 2;
  return (select count(*) from rulebook.mention_work)::int;
end $$;

-- One mention source: read its names, match them to orgs by alias, add suggested orgs for names never seen
-- before, learn producer ids as aliases, and write the links.
create or replace function rulebook.refresh_mentions(p_source text) returns jsonb language plpgsql as $$
declare n_names int; n_new int; n_alias int; n_links int;
begin
  n_names := rulebook.collect_mentions(p_source);

  -- Names never seen: suggested orgs (prefixes like "wiki" are ids, not names, so they never make orgs).
  with fresh as (
    select k, min(raw) as raw, bool_or(role = 'producer') as as_producer, bool_or(role = 'association') as as_assoc
    from rulebook.mention_work mm where role <> 'prefix'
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

  update rulebook.mention_work mm set org = a.thing_uuid, score = a.score
  from (select distinct on (alias_norm) alias_norm, thing_uuid, score from rulebook.aliases
        where target_kind = 'org' order by alias_norm, score desc, created_at) a
  where a.alias_norm = mm.k;

  -- A producer id on a row with exactly one organizer name is another name for that organizer.
  insert into rulebook.aliases (alias_norm, target_kind, thing_uuid, alias_raw, method, score)
  select distinct rulebook.norm(replace(mm.pid, '-', ' ')), 'org', mm.org, mm.pid, 'producer id on ' || p_source,
         rulebook.num('score.name_token')
  from rulebook.mention_work mm where mm.pid is not null and mm.org is not null and mm.role = 'organizer'
    and (select count(*) from rulebook.mention_work o where o.subject = mm.subject and o.role = 'organizer') = 1
    and rulebook.norm(replace(mm.pid, '-', ' ')) is not null
  on conflict do nothing;
  get diagnostics n_alias = row_count;

  insert into rulebook.links (subject_uuid, subject_table, rel, object_uuid, score, method, evidence)
  select distinct on (mm.subject, r.rel, mm.org) mm.subject, mm.subject_table, r.rel, mm.org,
         least(mm.score, case when o.status = 'confirmed' then 1 else o.kind_score end), 'named on ' || p_source, mm.raw
  from rulebook.mention_work mm join rulebook.orgs o on o.thing_uuid = mm.org
  cross join lateral (select case when mm.role = 'producer' or o.kind = 'producer' then 'produced_by'
                                  when o.kind = 'association' then 'sanctioned_by' else 'organized_by' end as rel) r
  where o.status <> 'rejected'
  order by mm.subject, r.rel, mm.org, mm.score desc
  on conflict do nothing;
  get diagnostics n_links = row_count;
  perform rulebook.register_things();
  return jsonb_build_object('source', p_source, 'names', n_names, 'new_orgs', n_new, 'id_aliases', n_alias,
                            'links_added', n_links,
                            'unmatched', (select count(*) from rulebook.mention_work where org is null and role <> 'prefix'));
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
  delete from rulebook.horse_key_work;
  insert into rulebook.horse_key_work (k, thing, n)
  select regexp_replace(lower(source_key), '[^a-z0-9]', '', 'g'), min(thing_uuid::text)::uuid, count(distinct thing_uuid)
  from ident.source_ids where kind = 'horse' and system = 'barrel' group by 1;
  insert into rulebook.links (subject_uuid, subject_table, rel, object_uuid, score, method, evidence, season)
  select hk.thing, 'ident.things',
         case h.kind when 'nominated_foal' then 'nominated_to' when 'enrolled_stallion' then 'enrolled_in' else 'paid_in' end,
         pk.thing_uuid, rulebook.num('score.horse_name_key'), 'barrel horse name key', h.horse_key || ' x' || h.n,
         case when h.y0 is null then '' when h.y1 is null or h.y1 = h.y0 then h.y0 else h.y0 || '-' || h.y1 end
  from barrel_db.horse_incentive_links h
  join rulebook.horse_key_work hk on hk.k = regexp_replace(lower(h.horse_key), '[^a-z0-9]', '', 'g') and hk.n = 1
  join (select distinct on (alias_norm) alias_norm, thing_uuid from rulebook.aliases
        where target_kind = 'program' order by alias_norm, score desc) pk on pk.alias_norm = rulebook.norm(h.program)
  on conflict do nothing;
  get diagnostics n_links = row_count;
  insert into rulebook.links (subject_uuid, subject_table, rel, object_uuid, score, method, evidence, season)
  select hk.thing, 'ident.things', 'enrolled_in', p.thing_uuid, rulebook.num('score.horse_name_key'),
         'stallion enrollment name', e.stallion || ' ' || coalesce(e.status, ''), coalesce(e.year, '')
  from barrel_db.incentive_stallion_enrollments e
  join rulebook.programs p on p.barrel_slug = e.program_slug
  join rulebook.horse_key_work hk on hk.k = regexp_replace(lower(e.stallion), '[^a-z0-9]', '', 'g') and hk.n = 1
  on conflict do nothing;
  get diagnostics n_enrolled = row_count;
  return jsonb_build_object('horse_program_links', n_links, 'stallion_enrollment_links', n_enrolled,
    'horse_rows_without_one_match', (select count(*) from barrel_db.horse_incentive_links h
      where not exists (select 1 from rulebook.horse_key_work w
                        where w.k = regexp_replace(lower(h.horse_key), '[^a-z0-9]', '', 'g') and w.n = 1)));
end $$;
