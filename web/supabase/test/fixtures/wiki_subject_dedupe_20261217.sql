-- HorseGPT: horse wiki shows one page per subject (2026-12-16). Target: Supabase project "HorseGPT APP". horsegpt schema only.
--
-- WHY: the wiki list grouped facts by the exact spelling of known_facts.subject_ref, while the subject page matched
-- lower(subject_ref). So "Cloverleaf barrel racing pattern" and "cloverleaf barrel racing pattern" (or a spelling with a
-- doubled space) were listed as two pages that both opened the same merged page. Nothing stopped two spellings being saved.
--
-- WHAT IT DOES
--   1. Merges spellings: for every subject (same kind group, event = result, same text ignoring case and extra spaces) the
--      spelling with the most facts (ties: earliest) becomes the one spelling. Facts with another spelling are moved to it.
--      A moved fact that would duplicate an existing one (same field, value and source) is retired instead (never deleted;
--      history is kept by the existing known_facts_log trigger).
--   2. Guard: a BEFORE INSERT/UPDATE trigger collapses spaces and re-uses the stored spelling when the same subject
--      already exists in another case, so a second spelling cannot be created again. Expression index for the lookup.
--   3. wiki_subjects and wiki_stats group by the lower-case, space-collapsed subject, so the list can never show twins.
--
-- PREVIEW (read-only): see the SELECTs at the bottom (they list the spellings that will be merged and the facts that move
-- or retire). UNDO: supabase/undo/UNDO_20261217132000_horsegpt_wiki_subject_dedupe.sql (functions/trigger only; merged
-- spellings are recorded in known_facts_log and in horsegpt_wiki_merge_log, so they can be moved back).

create index if not exists known_facts_subject_lower_idx on horsegpt.known_facts (lower(subject_ref));

create table if not exists horsegpt.wiki_merge_log (
  fact_id uuid not null,
  old_subject_ref text not null,
  new_subject_ref text not null,
  action text not null check (action in ('moved', 'retired_duplicate')),
  merged_at timestamptz not null default now()
);
alter table horsegpt.wiki_merge_log enable row level security;
alter table horsegpt.wiki_merge_log force row level security;
revoke all on horsegpt.wiki_merge_log from public, anon, authenticated;
grant select on horsegpt.wiki_merge_log to service_role;

create or replace function horsegpt.wiki_subject_key(p_ref text)
returns text language sql immutable set search_path = '' as $$
  select lower(btrim(regexp_replace(coalesce(p_ref, ''), '\s+', ' ', 'g')));
$$;
create or replace function horsegpt.wiki_kind_group(p_kind text)
returns text language sql immutable set search_path = '' as $$
  select case when p_kind = 'result' then 'event' else p_kind end;
$$;

-- 1. Merge
do $$
declare r record; v_dup boolean;
begin
  perform set_config('horsegpt.wiki_merge', 'on', true);
  for r in
    with g as (
      select horsegpt.wiki_kind_group(subject_kind) kg, horsegpt.wiki_subject_key(subject_ref) k, subject_ref,
             count(*) n, min(first_seen_at) f
        from horsegpt.known_facts group by 1, 2, 3),
    canon as (
      select distinct on (kg, k) kg, k, subject_ref canon from g order by kg, k, n desc, f, subject_ref)
    select f.id, f.subject_kind, f.subject_ref old_ref, c.canon, f.field, f.value_norm, f.source_id, f.status
      from horsegpt.known_facts f
      join canon c on c.kg = horsegpt.wiki_kind_group(f.subject_kind) and c.k = horsegpt.wiki_subject_key(f.subject_ref)
     where f.subject_ref <> c.canon
     order by f.first_seen_at, f.id
  loop
    select exists (select 1 from horsegpt.known_facts o
                    where o.subject_kind = r.subject_kind and o.subject_ref = r.canon and o.field = r.field
                      and o.value_norm = r.value_norm and o.source_id is not distinct from r.source_id) into v_dup;
    if v_dup then
      update horsegpt.known_facts set status = 'retired' where id = r.id and status <> 'retired';
      insert into horsegpt.wiki_merge_log (fact_id, old_subject_ref, new_subject_ref, action) values (r.id, r.old_ref, r.canon, 'retired_duplicate');
    else
      update horsegpt.known_facts set subject_ref = r.canon where id = r.id;
      insert into horsegpt.wiki_merge_log (fact_id, old_subject_ref, new_subject_ref, action) values (r.id, r.old_ref, r.canon, 'moved');
    end if;
  end loop;
end $$;

-- 2. Guard
create or replace function horsegpt.known_facts_one_spelling()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_ref text := btrim(regexp_replace(new.subject_ref, '\s+', ' ', 'g')); v_have text;
begin
  select o.subject_ref into v_have
    from horsegpt.known_facts o
   where lower(o.subject_ref) = lower(v_ref)
     and horsegpt.wiki_kind_group(o.subject_kind) = horsegpt.wiki_kind_group(new.subject_kind)
     and o.subject_ref <> v_ref and o.id is distinct from new.id
   group by o.subject_ref order by count(*) desc, o.subject_ref limit 1;
  -- also keep the spelling already stored when it is the exact same text
  new.subject_ref := coalesce(v_have, v_ref);
  return new;
end $$;
drop trigger if exists known_facts_one_spelling on horsegpt.known_facts;
create trigger known_facts_one_spelling before insert or update of subject_ref, subject_kind on horsegpt.known_facts
  for each row when (coalesce(current_setting('horsegpt.wiki_merge', true), 'off') <> 'on')
  execute function horsegpt.known_facts_one_spelling();

-- 3. Browse list and totals group by the normalised subject.
create or replace function horsegpt.wiki_subjects(p_kind text default null, p_q text default null, p_limit int default 40,
                                                  p_offset int default 0)
returns table (subject_kind text, subject_ref text, facts int, fields int, disputed int, last_checked timestamptz,
               sample_fields text[], total bigint)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare v_q text := nullif(btrim(regexp_replace(coalesce(p_q, ''), '[%_\\]', ' ', 'g')), '');
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_kind is not null and p_kind not in ('horse', 'person', 'event') then
    raise exception 'HG_BAD_KIND: horse, person or event' using errcode = '22023';
  end if;
  return query
  with v as (
    select horsegpt.wiki_kind_group(k.subject_kind) sk, k.subject_ref, horsegpt.wiki_subject_key(k.subject_ref) sref,
           k.field, k.status, k.last_confirmed_at
      from horsegpt.known_facts k
     where k.status <> 'retired'
       and (horsegpt.is_admin()
            or horsegpt.known_fact_visible(k.status, k.subject_kind, k.subject_ref, k.animal_id, k.event_id, k.rider_profile_id))
       and (p_kind is null or k.subject_kind = p_kind or (p_kind = 'event' and k.subject_kind = 'result'))
       and (v_q is null or k.subject_ref ilike '%' || v_q || '%' or k.value ilike '%' || v_q || '%')
  ), g as (
    select v.sk, v.sref, min(v.subject_ref) ref, count(*)::int n, count(distinct v.field)::int nf,
           count(*) filter (where v.status = 'disputed')::int nd, max(v.last_confirmed_at) lc,
           (array_agg(distinct v.field))[1:4] sf
      from v group by v.sk, v.sref
  )
  select g.sk, g.ref, g.n, g.nf, g.nd, g.lc, g.sf, count(*) over ()
    from g
   order by (v_q is not null and g.sref = horsegpt.wiki_subject_key(v_q)) desc, g.lc desc, g.ref
   limit least(greatest(coalesce(p_limit, 40), 1), 100) offset greatest(coalesce(p_offset, 0), 0);
end $$;

create or replace function horsegpt.wiki_stats()
returns table (facts bigint, horses bigint, people bigint, events bigint, from_our_data bigint, open_reviews bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  return query
  select count(*),
         count(distinct horsegpt.wiki_subject_key(k.subject_ref)) filter (where k.subject_kind = 'horse'),
         count(distinct horsegpt.wiki_subject_key(k.subject_ref)) filter (where k.subject_kind = 'person'),
         count(distinct horsegpt.wiki_subject_key(k.subject_ref)) filter (where k.subject_kind in ('event', 'result')),
         count(*) filter (where k.created_via = 'producer'),
         (select count(*) from horsegpt.fact_disputes d where d.status = 'open')
    from horsegpt.known_facts k
   where k.status <> 'retired'
     and (horsegpt.is_admin()
          or horsegpt.known_fact_visible(k.status, k.subject_kind, k.subject_ref, k.animal_id, k.event_id, k.rider_profile_id));
end $$;

revoke all on function horsegpt.known_facts_one_spelling(), horsegpt.wiki_subject_key(text), horsegpt.wiki_kind_group(text) from public, anon, authenticated;

-- PREVIEW (read-only; run BEFORE applying) ----------------------------------------------------------------------------
-- A. Subjects that exist under more than one spelling (these become one page each):
--    select horsegpt.wiki_kind_group(subject_kind) kind_group, horsegpt.wiki_subject_key(subject_ref) subject,
--           array_agg(distinct subject_ref) spellings, count(*) facts
--      from horsegpt.known_facts group by 1, 2
--     having count(distinct subject_ref) > 1 order by 2;
--    (The "Cloverleaf barrel racing pattern" pair shows here. Run the same without "having" filtered to
--     lower(subject_ref) like '%cloverleaf%' to see its rows.)
-- B. Facts that would be retired as exact duplicates after the merge (instead of moved):
--    select a.id, a.subject_ref, b.subject_ref canonical_like, a.field, a.value
--      from horsegpt.known_facts a join horsegpt.known_facts b
--        on a.id <> b.id and a.subject_kind = b.subject_kind and a.subject_ref <> b.subject_ref
--       and horsegpt.wiki_subject_key(a.subject_ref) = horsegpt.wiki_subject_key(b.subject_ref)
--       and a.field = b.field and a.value_norm = b.value_norm and a.source_id is not distinct from b.source_id;
