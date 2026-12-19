-- HorseGPT: Horse wiki browse page (2026-12-16). Target: Supabase project "HorseGPT APP". Touches only the horsegpt schema.
--
-- WHAT THIS ADDS, IN PLAIN WORDS
--   Members can browse every saved fact (horsegpt.known_facts) by horse, rider and event, see where it came from,
--   the date it was true, other values sources gave, and its history; say "looks right" / "looks wrong"; and
--   suggest a correction (new value, reason, proof link). Trust rules (community-records plan):
--     * A vote never changes a fact. Votes are only counted and shown.
--     * A member's suggestion never replaces a fact by itself. It goes to the admin review queue; an admin keeps
--       the fact (upheld), uses the suggested value (corrected: the old fact is retired and linked, never deleted)
--       or rejects the suggestion.
--     * A suggestion against a fact from an association, registry or our own results database (trust 4-5) without
--       a proof link does not mark that fact "disputed"; it waits in the queue. With a proof link, or against a
--       lower-trust fact, the fact shows "disputed" while it is reviewed (the value stays until an admin decides).
--   Facts also come from HorseGPT's own results database now (standings, event placings, sire offspring, sales,
--   payouts) through svc_fact_record_db, which links the fact to our own results page (app_path).
--
-- CHANGES TO EXISTING OBJECTS (called out):
--   horsegpt.known_facts    + column app_path (nullable; our own page a database fact came from)
--   horsegpt.fact_disputes  + column proposed_value (nullable; the value the member suggests)
--   No existing function is replaced. No row is changed or deleted.
--
-- UNDO (run as the database owner, in this order):
--   drop function if exists horsegpt.wiki_subjects(text, text, int, int), horsegpt.wiki_subject(text, text),
--     horsegpt.wiki_challenge(uuid, text, text, text), horsegpt.wiki_vote(uuid, smallint), horsegpt.wiki_stats(),
--     horsegpt.admin_wiki_queue(int), horsegpt.svc_fact_record_db(text, text, text, text, text, date, text, text, smallint,
--     text, text, text);
--   drop table if exists horsegpt.fact_votes;
--   alter table horsegpt.fact_disputes drop column if exists proposed_value;
--   alter table horsegpt.known_facts drop column if exists app_path;

-- ===========================================================================
-- 1. COLUMNS AND TABLE
-- ===========================================================================
alter table horsegpt.known_facts add column if not exists app_path text
  check (app_path is null or (app_path ~ '^/[A-Za-z0-9/_%.?=&+~-]*$' and char_length(app_path) <= 400));
alter table horsegpt.fact_disputes add column if not exists proposed_value text
  check (proposed_value is null or char_length(btrim(proposed_value)) between 1 and 1000);

-- "Looks right" (+1) / "looks wrong" (-1). One per member per fact. Never changes the fact.
create table if not exists horsegpt.fact_votes (
  fact_id uuid not null references horsegpt.known_facts (id),
  voter uuid not null references auth.users (id) on delete cascade,
  vote smallint not null check (vote in (-1, 1)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (fact_id, voter)
);
create index if not exists fact_votes_voter_idx on horsegpt.fact_votes (voter);
alter table horsegpt.fact_votes enable row level security;
alter table horsegpt.fact_votes force row level security;
drop policy if exists fact_votes_select_own on horsegpt.fact_votes;
create policy fact_votes_select_own on horsegpt.fact_votes for select to authenticated
  using (voter = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.fact_votes from public, anon, authenticated, service_role;
grant select on horsegpt.fact_votes to authenticated, service_role;

-- ===========================================================================
-- 2. MEMBER FUNCTIONS
-- ===========================================================================

-- Browse list: one row per subject the member may see. p_kind: horse | person | event (event and result) | null = all.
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
    select case when k.subject_kind = 'result' then 'event' else k.subject_kind end sk, k.subject_ref, k.field, k.status,
           k.last_confirmed_at
      from horsegpt.known_facts k
     where k.status <> 'retired'
       and (horsegpt.is_admin()
            or horsegpt.known_fact_visible(k.status, k.subject_kind, k.subject_ref, k.animal_id, k.event_id, k.rider_profile_id))
       and (p_kind is null or k.subject_kind = p_kind or (p_kind = 'event' and k.subject_kind = 'result'))
       and (v_q is null or k.subject_ref ilike '%' || v_q || '%' or k.value ilike '%' || v_q || '%')
  ), g as (
    select v.sk, v.subject_ref, count(*)::int n, count(distinct v.field)::int nf,
           count(*) filter (where v.status = 'disputed')::int nd, max(v.last_confirmed_at) lc,
           (array_agg(distinct v.field))[1:4] sf
      from v group by v.sk, v.subject_ref
  )
  select g.sk, g.subject_ref, g.n, g.nf, g.nd, g.lc, g.sf, count(*) over ()
    from g
   order by (v_q is not null and lower(g.subject_ref) = lower(v_q)) desc, g.lc desc, g.subject_ref
   limit least(greatest(coalesce(p_limit, 40), 1), 100) offset greatest(coalesce(p_offset, 0), 0);
end $$;

-- Totals for the wiki header.
create or replace function horsegpt.wiki_stats()
returns table (facts bigint, horses bigint, people bigint, events bigint, from_our_data bigint, open_reviews bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  return query
  select count(*),
         count(distinct k.subject_ref) filter (where k.subject_kind = 'horse'),
         count(distinct k.subject_ref) filter (where k.subject_kind = 'person'),
         count(distinct k.subject_ref) filter (where k.subject_kind in ('event', 'result')),
         count(*) filter (where k.created_via = 'producer'),
         (select count(*) from horsegpt.fact_disputes d where d.status = 'open')
    from horsegpt.known_facts k
   where k.status <> 'retired'
     and (horsegpt.is_admin()
          or horsegpt.known_fact_visible(k.status, k.subject_kind, k.subject_ref, k.animal_id, k.event_id, k.rider_profile_id));
end $$;

-- One subject's page: every visible fact with its sources, history (no member names or ids), open suggestions
-- (no member names), vote counts and the member's own vote. best = the value that stands for its field.
create or replace function horsegpt.wiki_subject(p_kind text, p_ref text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_ref text := btrim(coalesce(p_ref, '')); v jsonb;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  with f as (
    select k.* from horsegpt.known_facts k
     where (k.subject_kind = p_kind or (p_kind = 'event' and k.subject_kind = 'result'))
       and lower(k.subject_ref) = lower(v_ref)
       and k.status <> 'retired'
       and (horsegpt.is_admin()
            or horsegpt.known_fact_visible(k.status, k.subject_kind, k.subject_ref, k.animal_id, k.event_id, k.rider_profile_id))
  ), r as (
    select f.*, row_number() over (partition by f.field
                                   order by f.trust_level desc, f.sources_count desc, f.last_confirmed_at desc, f.id) rn
      from f
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', r.id, 'subject_kind', r.subject_kind, 'subject', r.subject_ref, 'field', r.field, 'value', r.value, 'unit', r.unit,
      'as_of', r.as_of, 'trust', r.trust_level, 'status', r.status, 'via', r.created_via, 'sources_count', r.sources_count,
      'checked', r.last_confirmed_at, 'fresh', (r.refresh_after is null or r.refresh_after > now()), 'best', r.rn = 1,
      'quote', r.quote, 'app_path', r.app_path,
      'source', (select jsonb_build_object('url', w.url_canonical, 'title', w.title, 'site', w.domain)
                   from horsegpt.web_sources w where w.id = r.source_id),
      'other_sources', (select coalesce(jsonb_agg(jsonb_build_object('url', w.url_canonical, 'title', w.title, 'site', w.domain,
                                                                     'quote', s.quote) order by s.first_seen_at), '[]'::jsonb)
                          from horsegpt.known_fact_sources s join horsegpt.web_sources w on w.id = s.source_id
                         where s.fact_id = r.id and s.source_id is distinct from r.source_id),
      'replaces', (select jsonb_build_object('value', o.value, 'status', o.status) from horsegpt.known_facts o
                    where o.id = r.supersedes_id),
      'history', (select coalesce(jsonb_agg(jsonb_build_object('action', l.action, 'old_status', l.old_status,
                                   'new_status', l.new_status, 'old_value', l.old_value, 'new_value', l.new_value,
                                   'why', regexp_replace(coalesce(l.reason, ''), ' [0-9a-f-]{36}$', ''), 'by', l.actor,
                                   'at', l.changed_at) order by l.changed_at desc), '[]'::jsonb)
                    from (select * from horsegpt.fact_change_log l2 where l2.fact_id in (r.id, r.supersedes_id)
                          order by l2.changed_at desc limit 12) l),
      'suggestions', (select coalesce(jsonb_agg(jsonb_build_object('value', d.proposed_value, 'reason', d.reason,
                                       'proof', d.evidence_url, 'status', d.status, 'note', d.resolution_note,
                                       'mine', d.opened_by = v_me, 'at', d.created_at) order by d.created_at desc), '[]'::jsonb)
                        from (select * from horsegpt.fact_disputes d2 where d2.fact_id = r.id
                              order by d2.created_at desc limit 10) d),
      'up', (select count(*) from horsegpt.fact_votes x where x.fact_id = r.id and x.vote = 1),
      'down', (select count(*) from horsegpt.fact_votes x where x.fact_id = r.id and x.vote = -1),
      'my_vote', (select x.vote from horsegpt.fact_votes x where x.fact_id = r.id and x.voter = v_me)
    ) order by r.field, r.rn), '[]'::jsonb)
    into v from r;
  return v;
end $$;

-- "Looks right" (1), "looks wrong" (-1) or take the vote back (0). Votes never change a fact's value or status.
create or replace function horsegpt.wiki_vote(p_fact uuid, p_vote smallint)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); f horsegpt.known_facts%rowtype;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_vote is null or p_vote not in (-1, 0, 1) then raise exception 'HG_BAD_VOTE: 1, 0 or -1' using errcode = '22023'; end if;
  select * into f from horsegpt.known_facts k where k.id = p_fact;
  if not found or f.status = 'retired'
     or not (horsegpt.is_admin()
             or horsegpt.known_fact_visible(f.status, f.subject_kind, f.subject_ref, f.animal_id, f.event_id, f.rider_profile_id)) then
    raise exception 'HG_NOT_FOUND: no such fact' using errcode = '22023';
  end if;
  if p_vote = 0 then
    delete from horsegpt.fact_votes x where x.fact_id = p_fact and x.voter = v_me;
  else
    insert into horsegpt.fact_votes (fact_id, voter, vote) values (p_fact, v_me, p_vote)
    on conflict (fact_id, voter) do update set vote = excluded.vote, updated_at = now();
  end if;
end $$;

-- "This is wrong", with an optional suggested value and proof link. One open suggestion per member per fact,
-- 20 a day (admins unlimited). Goes to the admin review queue; never changes the value by itself.
create or replace function horsegpt.wiki_challenge(p_fact uuid, p_reason text, p_proposed_value text default null,
                                                   p_evidence_url text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); f horsegpt.known_facts%rowtype; v_id uuid;
        v_val text := nullif(btrim(coalesce(p_proposed_value, '')), '');
        v_url text := nullif(btrim(coalesce(p_evidence_url, '')), '');
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into f from horsegpt.known_facts k where k.id = p_fact for update;
  if not found or f.status = 'retired'
     or not (horsegpt.is_admin()
             or horsegpt.known_fact_visible(f.status, f.subject_kind, f.subject_ref, f.animal_id, f.event_id, f.rider_profile_id)) then
    raise exception 'HG_NOT_FOUND: no such fact' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'HG_REASON: say why the fact is wrong' using errcode = '22023';
  end if;
  if v_val is not null and lower(v_val) = lower(btrim(f.value)) then
    raise exception 'HG_SAME_VALUE: that is the value we already show' using errcode = '22023';
  end if;
  if v_url is not null and (v_url !~ '^https?://[^ ]+$' or char_length(v_url) > 1000) then
    raise exception 'HG_BAD_URL: the proof link must start with http:// or https://' using errcode = '22023';
  end if;
  if exists (select 1 from horsegpt.fact_disputes d where d.fact_id = p_fact and d.opened_by = v_me and d.status = 'open') then
    raise exception 'HG_ALREADY_OPEN: you already sent a correction for this fact' using errcode = '23505';
  end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt.fact_disputes d
       where d.opened_by = v_me and d.created_at > now() - interval '1 day') >= 20 then
    raise exception 'HG_DISPUTE_LIMIT: 20 corrections a day' using errcode = '54000';
  end if;
  insert into horsegpt.fact_disputes (fact_id, opened_by, reason, evidence_url, fact_status_before, proposed_value)
  values (p_fact, v_me, left(btrim(p_reason), 1000), v_url, f.status, left(v_val, 1000))
  returning id into v_id;
  -- A higher-level source is not marked disputed by a member's word alone: it needs a proof link.
  if f.status <> 'disputed' and (f.trust_level <= 3 or v_url is not null) then
    perform set_config('horsegpt.fact_reason', 'member correction ' || v_id::text, true);
    update horsegpt.known_facts k set status = 'disputed' where k.id = p_fact;
    perform set_config('horsegpt.fact_reason', '', true);
  end if;
  return v_id;
end $$;

-- ===========================================================================
-- 3. ADMIN AND SERVER FUNCTIONS
-- ===========================================================================

-- Open corrections, oldest first, with the fact, its trust and the votes. Decided with horsegpt.admin_fact_resolve.
create or replace function horsegpt.admin_wiki_queue(p_limit int default 100)
returns table (dispute_id uuid, fact_id uuid, subject_kind text, subject_ref text, field text, value text, trust_level smallint,
               fact_status text, proposed_value text, reason text, evidence_url text, created_at timestamptz, up bigint,
               down bigint, source_url text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can see the wiki review queue' using errcode = '42501'; end if;
  return query
  select d.id, k.id, k.subject_kind, k.subject_ref, k.field, k.value, k.trust_level, k.status, d.proposed_value, d.reason,
         d.evidence_url, d.created_at,
         (select count(*) from horsegpt.fact_votes x where x.fact_id = k.id and x.vote = 1),
         (select count(*) from horsegpt.fact_votes x where x.fact_id = k.id and x.vote = -1),
         (select w.url_canonical from horsegpt.web_sources w where w.id = k.source_id)
    from horsegpt.fact_disputes d join horsegpt.known_facts k on k.id = d.fact_id
   where d.status = 'open'
   order by d.created_at
   limit least(greatest(coalesce(p_limit, 100), 1), 500);
end $$;

-- A fact read from HorseGPT's own results database (standings, placings, sire offspring, sales, payouts).
-- Saved as created_via 'producer' with its source page when the results row has one, and our own page (app_path).
create or replace function horsegpt.svc_fact_record_db(p_subject_kind text, p_subject_ref text, p_field text, p_value text,
                                                       p_unit text default null, p_as_of date default null,
                                                       p_source_url text default null, p_quote text default null,
                                                       p_trust_level smallint default 3, p_refresh_class text default 'final_result',
                                                       p_app_path text default null, p_source_title text default null)
returns table (fact_id uuid, outcome text)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare v_src uuid; v_id uuid; v_out text;
begin
  if (select auth.uid()) is not null then raise exception 'Server only' using errcode = '42501'; end if;
  if coalesce(p_trust_level, 3) not between 3 and 4 then
    raise exception 'HG_BAD_TRUST: our own data is trust 3 or 4' using errcode = '22023';
  end if;
  if p_source_url ~ '^https?://[^ ]+$' then
    select w.id into v_src from horsegpt.web_sources w where w.url_canonical = horsegpt.research_url_canonical(p_source_url);
    if v_src is null then
      select s.source_id into v_src
        from horsegpt.svc_source_upsert(p_url => p_source_url, p_title => left(p_source_title, 300),
                                        p_refresh_class => p_refresh_class, p_trust_rank => coalesce(p_trust_level, 3)::smallint) s;
    end if;
  end if;
  select r.fact_id, r.outcome into v_id, v_out
    from horsegpt.svc_fact_record(p_subject_kind, p_subject_ref, p_field, p_value, p_unit, p_as_of, v_src, p_quote, null,
                                  coalesce(p_trust_level, 3)::smallint, p_refresh_class, 'producer', null) r;
  if p_app_path is not null and v_id is not null then
    update horsegpt.known_facts k set app_path = left(p_app_path, 400) where k.id = v_id and k.app_path is null;
  end if;
  return query select v_id, v_out;
end $$;

-- ===========================================================================
-- 4. GRANTS
-- ===========================================================================
do $$
declare r record;
  v_member text[] := array['wiki_subjects', 'wiki_stats', 'wiki_subject', 'wiki_vote', 'wiki_challenge', 'admin_wiki_queue'];
  v_server text[] := array['svc_fact_record_db'];
begin
  for r in select p.oid::regprocedure as f, p.proname from pg_proc p
           where p.pronamespace = 'horsegpt'::regnamespace and p.proname = any (v_member || v_server) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', r.f);
    if r.proname = any (v_member) then execute format('grant execute on function %s to authenticated', r.f); end if;
    if r.proname = any (v_server) then execute format('grant execute on function %s to service_role', r.f); end if;
  end loop;
end $$;
