-- Rulebook, part 2: helpers, and filling the org and program lists from what the database already holds.
-- Every function is safe to rerun: it only adds what is missing. Undo: UNDO_20261219_rulebook.sql.

create or replace function rulebook.setting(p_key text) returns jsonb language sql stable as $$
  select value from rulebook.settings where key = p_key $$;
create or replace function rulebook.num(p_key text) returns numeric language sql stable as $$
  select (value #>> '{}')::numeric from rulebook.settings where key = p_key $$;

-- A name as it is compared: lower case, letters and digits only, filler words (settings strip_words) dropped.
create or replace function rulebook.norm(p text) returns text language sql stable as $$
  select nullif(btrim(regexp_replace(regexp_replace(
           regexp_replace(lower(coalesce(p, '')), '[^a-z0-9]+', ' ', 'g'),
           '\m(' || (select string_agg(w, '|') from jsonb_array_elements_text(rulebook.setting('strip_words')) w) || ')\M',
           ' ', 'g'), '\s+', ' ', 'g')), '') $$;

-- What kind of organization a name sounds like (settings org_kind_patterns, in their listed order); a name in
-- capitals like an abbreviation (settings abbrev_pattern) is an association.
create or replace function rulebook.org_kind(p_name text, p_default text default 'unknown') returns text
language sql stable as $$
  select coalesce((select k from (values (1, 'producer'), (2, 'series'), (3, 'club'), (4, 'venue'), (5, 'association')) o(i, k)
                   where lower(btrim(p_name)) ~ (rulebook.setting('org_kind_patterns') ->> k)
                   order by i limit 1),
                  case when btrim(p_name) ~ (rulebook.setting('abbrev_pattern') #>> '{}') then 'association' end,
                  p_default) $$;

-- A date written like "January 10th, 2027" or "2027-01-10"; null when it can't be read for sure.
create or replace function rulebook.try_date(p text) returns date language plpgsql immutable as $$
declare m text[];
begin
  m := regexp_match(coalesce(p, ''), '(\d{4}-\d{2}-\d{2})');
  if m is not null then return m[1]::date; end if;
  m := regexp_match(lower(coalesce(p, '')),
    '(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+((?:19|20)\d\d)');
  if m is not null then return to_date(m[1] || ' ' || m[2] || ' ' || m[3], 'FMMonth DD YYYY'); end if;
  return null;
exception when others then return null;
end $$;

-- Puts an org or program into ident.things under its own UUID.
create or replace function rulebook.register_things() returns integer language sql as $$
  with o as (
    insert into ident.things (thing_uuid, kind, label, home_table, home_key)
    select thing_uuid, case kind when 'association' then 'association' when 'producer' then 'producer'
                             else 'organization' end, name, 'rulebook.orgs', thing_uuid::text
    from rulebook.orgs on conflict do nothing returning 1),
  p as (
    insert into ident.things (thing_uuid, kind, label, home_table, home_key)
    select thing_uuid, 'program', name, 'rulebook.programs', thing_uuid::text
    from rulebook.programs on conflict do nothing returning 1)
  select (select count(*) from o)::int + (select count(*) from p)::int $$;

-- Orgs: every association on the old list, plus the seed list, with their names and abbreviations as aliases.
create or replace function rulebook.seed_orgs() returns jsonb language plpgsql as $$
declare added int; aliased int;
begin
  insert into rulebook.orgs (kind, name, abbrev, website, country, disciplines, equine_association_id, status,
                             kind_score, origin)
  select 'association', a.name, a.abbrev, nullif(a.website, ''), a.country, a.discipline_ids, a.id,
         'confirmed', 1, 'equine_db.associations'
  from equine_db.associations a where a.merged_into is null
  on conflict (equine_association_id) do nothing;
  get diagnostics added = row_count;
  insert into rulebook.orgs (kind, name, abbrev, website, status, kind_score, origin)
  select s.kind, s.name, s.abbrev, s.website, 'confirmed', 1, 'rulebook.seed_orgs' from rulebook.seed_orgs s
  where not exists (select 1 from rulebook.orgs o where rulebook.norm(o.abbrev) = rulebook.norm(s.abbrev)
                    or rulebook.norm(o.name) = rulebook.norm(s.name));
  insert into rulebook.aliases (alias_norm, target_kind, thing_uuid, alias_raw, method, score)
  select n, 'org', o.thing_uuid, raw, m, rulebook.num('score.exact_alias')
  from rulebook.orgs o cross join lateral (values (rulebook.norm(o.name), o.name, 'own name'),
                                                  (rulebook.norm(o.abbrev), o.abbrev, 'abbreviation')) v(n, raw, m)
  where n is not null and o.merged_into is null
  on conflict do nothing;
  get diagnostics aliased = row_count;
  return jsonb_build_object('orgs_added', added, 'aliases_added', aliased, 'things_added', rulebook.register_things());
end $$;

-- Programs: the program directory, plus every incentive the barrel tables name (rules, events, payouts,
-- enrollments, horse links), with names and ids as aliases.
create or replace function rulebook.seed_programs() returns jsonb language plpgsql as $$
declare from_dir int; from_barrel int; aliased int;
begin
  insert into rulebook.programs (slug, name, kind, website, equine_program_id, origin)
  select p.slug, p.name, p.kind, nullif(p.website, ''), p.id, 'equine_db.programs'
  from equine_db.programs p where p.merged_into is null
  on conflict do nothing;
  get diagnostics from_dir = row_count;
  with b as (
    select program_slug, max(program) as program from (
      select program_slug, program from barrel_db.incentive_rules_fees
      union all select program_slug, program from barrel_db.incentive_events
      union all select program_slug, program from barrel_db.incentive_payouts
      union all select program_slug, program from barrel_db.incentive_stallion_enrollments) u
    where program_slug is not null group by program_slug)
  insert into rulebook.programs (slug, name, kind, barrel_slug, origin)
  select case when exists (select 1 from rulebook.programs x where x.slug = b.program_slug)
              then 'barrel_' || b.program_slug else b.program_slug end,
         coalesce(b.program, b.program_slug), 'incentive', b.program_slug, 'barrel_db incentive tables'
  from b on conflict do nothing;
  get diagnostics from_barrel = row_count;
  update rulebook.programs p set currency = c.value, updated_at = now()
  from jsonb_each_text(rulebook.setting('program_currency')) c
  where p.barrel_slug = c.key and p.currency is distinct from c.value;
  insert into rulebook.aliases (alias_norm, target_kind, thing_uuid, alias_raw, method, score)
  select n, 'program', p.thing_uuid, raw, m, rulebook.num('score.exact_alias')
  from rulebook.programs p cross join lateral (values (rulebook.norm(p.name), p.name, 'own name'),
                                                      (rulebook.norm(p.barrel_slug), p.barrel_slug, 'barrel id')) v(n, raw, m)
  where n is not null and p.merged_into is null
  on conflict do nothing;
  get diagnostics aliased = row_count;
  return jsonb_build_object('directory_added', from_dir, 'incentives_added', from_barrel, 'aliases_added', aliased,
                            'things_added', rulebook.register_things());
end $$;

-- Which org runs each program: the directory's own association id; a program id that starts with an
-- association's abbreviation (aqha_...); a program named the same as an association (SABRA); or a program
-- name that holds an abbreviation as a word (WPRA Pro Elite Sire Incentive). Scores are settings.
create or replace function rulebook.link_programs() returns integer language plpgsql as $$
declare n int;
begin
  with abbr as (
    select o.thing_uuid, o.abbrev, rulebook.norm(o.abbrev) as k from rulebook.orgs o
    where o.kind = 'association' and o.merged_into is null and length(coalesce(o.abbrev, '')) >= 3),
  found as (
    select p.thing_uuid as program, o.thing_uuid as org, 1.0 as score, 'directory association id' as method,
           a.name as evidence
    from rulebook.programs p join equine_db.programs ep on ep.id = p.equine_program_id
    join equine_db.associations a on a.id = ep.association_id
    join rulebook.orgs o on o.equine_association_id = a.id
    union all
    select p.thing_uuid, ab.thing_uuid, rulebook.num('score.slug_prefix'), 'program id starts with abbreviation', p.slug
    from rulebook.programs p join abbr ab on split_part(lower(p.slug), '_', 1) = replace(ab.k, ' ', '')
    union all
    select p.thing_uuid, al.thing_uuid, rulebook.num('score.exact_alias'), 'program has the org''s name', p.name
    from rulebook.programs p join rulebook.aliases al on al.target_kind = 'org' and al.alias_norm = rulebook.norm(p.name)
    union all
    select p.thing_uuid, ab.thing_uuid, rulebook.num('score.name_token'), 'program name holds abbreviation', p.name
    from rulebook.programs p join abbr ab on p.name ~ ('\m' || regexp_replace(ab.abbrev, '([^A-Za-z0-9])', '\\\1', 'g') || '\M')),
  best as (select distinct on (program, org) * from found order by program, org, score desc)
  insert into rulebook.links (subject_uuid, subject_table, rel, object_uuid, score, method, evidence)
  select program, 'rulebook.programs', 'run_by', org, score, method, evidence from best
  on conflict (subject_uuid, rel, object_uuid, season) do update set score = greatest(rulebook.links.score, excluded.score)
  where rulebook.links.status = 'auto' and excluded.score > rulebook.links.score;
  get diagnostics n = row_count;
  return n;
end $$;
