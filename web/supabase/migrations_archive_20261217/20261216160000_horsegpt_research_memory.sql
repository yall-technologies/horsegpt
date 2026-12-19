-- HorseGPT: research memory (2026-12-16). Target: Supabase project "HorseGPT APP".
-- Touches only the horsegpt schema. Nothing here reads or changes fleet_ops, mail or public.
--
-- WHAT THIS ADDS, IN PLAIN WORDS
--   "When someone asks the AI and it researches, save it so we never pay to pull it again."
--   It works the way Perplexity does: HorseGPT keeps its own list of every web page it has read and re-checks
--   each page on a schedule that depends on what kind of page it is, instead of searching the web again.
--     * web_sources: one row per web page ever read (address, site, title, a short extract of at most 2,000
--       characters and the link; never a full copy of the page), a fingerprint of the page so a re-check can
--       tell if anything changed, and when it is next due for a re-check. Members can read it.
--     * refresh_rules: how often each kind of page is re-checked. An official final result or a pedigree is
--       never re-checked; a live event every 10 minutes; news daily; rulebooks monthly. Admins edit it.
--     * web_searches: every paid web search, so the same search is not paid for again inside its window.
--     * known_facts: the shared fact book for public-web facts (a horse's sire, a run time, a payout),
--       each with where it came from, a trust level from 1 (unverified member claim) to 5 (official
--       registry), and a status (pending, official, disputed, corrected, upheld, final, retired).
--       Facts are never deleted, only retired. Members read them, except retired ones, anything about a
--       name on the "never show" list, and anything tied to a youth rider page.
--       (Different from the private per-member "facts" table that uploads fill.)
--     * known_fact_sources: every page that confirmed a fact (two different sites = trust level 3).
--     * fact_change_log: a permanent record of every new fact and every status or value change (who, when,
--       old, new, why). Admins read it; nobody can change or delete it.
--     * fact_disputes: a member can say "this fact is wrong" with a reason and a link (one open dispute per
--       member per fact, 20 a day). Admins decide: upheld (the fact stands), corrected (new value), or
--       rejected (dispute thrown out).
--     * answer_cache_deps: which saved answers used which facts and pages. When a fact or page changes,
--       every saved answer that used it is thrown away at once, so nobody gets a stale answer.
--     * research_log: one row per lookup (answered from our own fact book, reused an earlier search,
--       paid web search, page fetch) with its cost, so admins can see the money saved per day.
--   When two sources disagree, the lower-trust one is kept as "pending" if the gap is 2+ trust levels;
--   otherwise both are marked disputed and a row lands in the existing fact review queue (fact_proposals).
--   When an admin approves or rejects that review row, the fact becomes official or retired.
--
-- CHANGES TO EXISTING OBJECTS (called out):
--   horsegpt.system_settings  + row 'research_cost_per_search_usd' (0.005), used by the savings report.
--   horsegpt.fact_proposals   + trigger fact_proposals_to_known_facts (review decision flows to known_facts).
--   No existing table gets a new column; no existing function is replaced.
--
-- UNDO (run as the database owner, in this order):
--   drop trigger if exists fact_proposals_to_known_facts on horsegpt.fact_proposals;
--   drop function if exists
--     horsegpt.research_lookup(text, text, text[]), horsegpt.fact_dispute(uuid, text, text),
--     horsegpt.admin_fact_resolve(uuid, text, text, text), horsegpt.admin_fact_set_status(uuid, text, text),
--     horsegpt.admin_research_savings(date, date), horsegpt.svc_search_seen(text, text, uuid),
--     horsegpt.svc_search_record(text, text, uuid[], int, interval, numeric, uuid),
--     horsegpt.svc_source_upsert(text, text, text, text, text, text, smallint, text, text, smallint, numeric, uuid),
--     horsegpt.svc_fact_record(text, text, text, text, text, date, uuid, text, numeric, smallint, text, text, uuid),
--     horsegpt.svc_cache_link(uuid, uuid[], uuid[]), horsegpt.svc_due_refresh(int),
--     horsegpt.svc_research_log(text, numeric, uuid, uuid, text, text),
--     horsegpt.known_fact_visible(text, text, text, uuid, uuid, uuid), horsegpt.research_url_canonical(text),
--     horsegpt.research_url_domain(text), horsegpt.research_query_hash(text), horsegpt.research_cost_per_search(),
--     horsegpt.research_refresh_at(text), horsegpt.known_facts_log(), horsegpt.known_facts_expire_cache(),
--     horsegpt.web_sources_expire_cache(), horsegpt.research_refuse_change(), horsegpt.fact_proposals_to_known_facts()
--     cascade;
--   drop table if exists horsegpt.answer_cache_deps, horsegpt.fact_disputes, horsegpt.fact_change_log,
--     horsegpt.known_fact_sources, horsegpt.known_facts, horsegpt.web_searches, horsegpt.research_log,
--     horsegpt.web_sources, horsegpt.refresh_rules;
--   delete from horsegpt.system_settings where key = 'research_cost_per_search_usd';

-- ===========================================================================
-- 0. small pure helpers
-- ===========================================================================

-- Same search text after lower-casing and squeezing spaces/punctuation = same search (same rule as cache_get).
create or replace function horsegpt.research_query_hash(p_query text)
returns text language sql immutable set search_path = '' as $$
  select encode(extensions.digest(btrim(regexp_replace(lower(coalesce(p_query, '')), '[^[:alnum:]]+', ' ', 'g')), 'sha256'), 'hex');
$$;

-- Canonical page address: lower-case scheme and host, no "#part", no tracking tags (utm_*, fbclid, gclid, ...),
-- remaining query parameters sorted, no trailing slash.
create or replace function horsegpt.research_url_canonical(p_url text)
returns text language plpgsql immutable set search_path = '' as $$
declare v text := btrim(coalesce(p_url, '')); v_head text; v_path text; v_query text; m text[];
begin
  v := regexp_replace(v, '#.*$', '');
  m := regexp_match(v, '^([A-Za-z][A-Za-z0-9+.-]*://[^/?#]+)([^?]*)(\?.*)?$');
  if m is null then return null; end if;
  v_head := lower(m[1]);
  v_path := coalesce(m[2], '');
  v_query := nullif(substr(coalesce(m[3], ''), 2), '');
  if v_head ~ '^http://[^/]+:80$' then v_head := regexp_replace(v_head, ':80$', ''); end if;
  if v_head ~ '^https://[^/]+:443$' then v_head := regexp_replace(v_head, ':443$', ''); end if;
  if v_query is not null then
    select string_agg(q, '&' order by q) into v_query
      from unnest(string_to_array(v_query, '&')) q
     where q <> '' and q !~* '^(utm_[a-z_]*|fbclid|gclid|dclid|msclkid|mc_cid|mc_eid|ref_src|igshid)(=|$)';
  end if;
  v_path := regexp_replace(v_path, '/+$', '');
  return v_head || v_path || coalesce('?' || v_query, '');
end $$;

-- Site name from an address, without "www.".
create or replace function horsegpt.research_url_domain(p_url text)
returns text language sql immutable set search_path = '' as $$
  select regexp_replace(lower((regexp_match(coalesce(p_url, ''), '^[A-Za-z][A-Za-z0-9+.-]*://([^/?#:]+)'))[1]), '^www\.', '');
$$;

-- ===========================================================================
-- 1. TABLES
-- ===========================================================================

-- How often each kind of page/fact is re-checked. ttl null = never re-checked.
create table horsegpt.refresh_rules (
  refresh_class text primary key check (refresh_class ~ '^[a-z_]{2,40}$'),
  ttl interval check (ttl is null or ttl >= interval '1 minute'),
  note text check (note is null or char_length(note) <= 300),
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);
create index refresh_rules_updated_by_idx on horsegpt.refresh_rules (updated_by);
insert into horsegpt.refresh_rules (refresh_class, ttl, note) values
  ('final_result', null, 'An official final result never changes unless disputed.'),
  ('live_event', interval '10 minutes', 'Results posting live during a show.'),
  ('upcoming_event', interval '1 day', 'Event pages before the show: dates, classes, added money.'),
  ('entries_open', interval '1 day', 'Entry lists while entries are open.'),
  ('standings', interval '7 days', 'Season standings and leaderboards.'),
  ('news', interval '1 day', 'News stories.'),
  ('pedigree', null, 'Sire, dam and breeding do not change.'),
  ('rulebook', interval '30 days', 'Association rulebooks.'),
  ('reference', interval '90 days', 'Reference pages: how-to, history, glossary.'),
  ('other', interval '7 days', 'Anything else.');
create trigger refresh_rules_touch before update on horsegpt.refresh_rules
  for each row execute function horsegpt.touch_updated_at();

-- One row per canonical web page ever fetched. Short extract + link only; never a full copy of a page.
create table horsegpt.web_sources (
  id uuid primary key default gen_random_uuid(),
  url_canonical text not null unique check (url_canonical ~ '^https?://[^ ]+$' and char_length(url_canonical) <= 2000),
  domain text not null check (char_length(domain) between 1 and 255),
  title text check (title is null or char_length(title) <= 300),
  publisher text check (publisher is null or char_length(publisher) <= 200),
  first_fetched_at timestamptz not null default now(),
  last_checked_at timestamptz not null default now(),
  content_sha256 text check (content_sha256 is null or content_sha256 ~ '^[0-9a-f]{64}$'),
  etag text check (etag is null or char_length(etag) <= 300),
  last_modified text check (last_modified is null or char_length(last_modified) <= 100),  -- HTTP header as sent
  http_status smallint check (http_status is null or http_status between 100 and 599),
  refresh_class text not null default 'other' references horsegpt.refresh_rules (refresh_class) on update cascade,
  next_check_at timestamptz,          -- null = never re-checked
  trust_rank smallint not null default 2 check (trust_rank between 1 and 5),
  snippet text check (snippet is null or char_length(snippet) <= 2000),
  times_used int not null default 0 check (times_used >= 0),
  updated_at timestamptz not null default now()
);
create index web_sources_due_idx on horsegpt.web_sources (next_check_at) where next_check_at is not null;
create index web_sources_domain_idx on horsegpt.web_sources (domain);
create index web_sources_refresh_class_idx on horsegpt.web_sources (refresh_class);
create trigger web_sources_touch before update on horsegpt.web_sources
  for each row execute function horsegpt.touch_updated_at();

-- Every paid web search, so the same search is not paid for twice inside its reuse window.
create table horsegpt.web_searches (
  id uuid primary key default gen_random_uuid(),
  query_hash text not null check (query_hash ~ '^[0-9a-f]{64}$'),
  query text not null check (char_length(query) between 1 and 500),
  provider text not null check (provider ~ '^[a-z0-9_.-]{2,40}$'),
  searched_at timestamptz not null default now(),
  source_ids uuid[] not null default '{}' check (cardinality(source_ids) <= 50),  -- loose: web_sources(id)
  result_count int check (result_count is null or result_count >= 0),
  reuse_until timestamptz not null
);
create index web_searches_lookup_idx on horsegpt.web_searches (query_hash, provider, reuse_until desc);

-- The shared fact book for public-web facts (not the private per-member horsegpt.facts).
create table horsegpt.known_facts (
  id uuid primary key default gen_random_uuid(),
  subject_kind text not null check (subject_kind in ('horse', 'event', 'result', 'person', 'organization', 'rule', 'other')),
  subject_ref text not null check (char_length(subject_ref) between 1 and 160 and subject_ref = btrim(subject_ref)),
  animal_id uuid references horsegpt.animals (id) on delete set null,     -- resolved through horse_links
  event_id uuid,                                                          -- loose: horsegpt.events(id)
  rider_profile_id uuid references horsegpt.profiles (id) on delete set null,  -- a rider page this fact is about
  field text not null check (field ~ '^[a-z0-9_]{1,60}$'),
  value text not null check (char_length(btrim(value)) between 1 and 1000),
  value_norm text generated always as (lower(btrim(regexp_replace(value, '\s+', ' ', 'g')))) stored,
  unit text check (unit is null or char_length(unit) <= 30),
  as_of date,
  source_id uuid references horsegpt.web_sources (id),                    -- null for producer/admin facts
  quote text check (quote is null or char_length(quote) <= 500),
  confidence numeric(4, 3) check (confidence is null or confidence between 0 and 1),
  trust_level smallint not null check (trust_level between 1 and 5),
  status text not null default 'official'
    check (status in ('pending', 'official', 'disputed', 'corrected', 'upheld', 'final', 'retired')),
  sources_count int not null default 1 check (sources_count >= 0),
  refresh_class text not null default 'other' references horsegpt.refresh_rules (refresh_class) on update cascade,
  first_seen_at timestamptz not null default now(),
  last_confirmed_at timestamptz not null default now(),
  refresh_after timestamptz,                                              -- null = never goes stale
  supersedes_id uuid references horsegpt.known_facts (id),
  proposal_id uuid references horsegpt.fact_proposals (id) on delete set null,
  appeal_ref text check (appeal_ref is null or char_length(appeal_ref) <= 120),  -- loose: future community appeals
  created_via text not null check (created_via in ('research', 'upload', 'producer', 'admin')),
  created_at timestamptz not null default now(),
  constraint known_facts_uniq unique nulls not distinct (subject_kind, subject_ref, field, value_norm, source_id)
);
create index known_facts_subject_idx on horsegpt.known_facts (subject_kind, subject_ref, field) where status <> 'retired';
create index known_facts_animal_idx on horsegpt.known_facts (animal_id);
create index known_facts_event_idx on horsegpt.known_facts (event_id);
create index known_facts_rider_idx on horsegpt.known_facts (rider_profile_id);
create index known_facts_source_idx on horsegpt.known_facts (source_id);
create index known_facts_supersedes_idx on horsegpt.known_facts (supersedes_id);
create index known_facts_proposal_idx on horsegpt.known_facts (proposal_id);
create index known_facts_refresh_class_idx on horsegpt.known_facts (refresh_class);

-- Every page that confirmed a fact (the first one included).
create table horsegpt.known_fact_sources (
  fact_id uuid not null references horsegpt.known_facts (id),
  source_id uuid not null references horsegpt.web_sources (id),
  quote text check (quote is null or char_length(quote) <= 500),
  first_seen_at timestamptz not null default now(),
  primary key (fact_id, source_id)
);
create index known_fact_sources_source_idx on horsegpt.known_fact_sources (source_id);

-- Append-only history of every fact.
create table horsegpt.fact_change_log (
  id bigint generated always as identity primary key,
  fact_id uuid not null references horsegpt.known_facts (id),
  action text not null check (action in ('insert', 'status', 'value', 'status_value')),
  old_status text,
  new_status text,
  old_value text,
  new_value text,
  reason text check (reason is null or char_length(reason) <= 1000),
  changed_by uuid references auth.users (id) on delete set null,
  actor text not null check (actor in ('service', 'member', 'admin')),
  changed_at timestamptz not null default now()
);
create index fact_change_log_fact_idx on horsegpt.fact_change_log (fact_id, changed_at);
create index fact_change_log_changed_by_idx on horsegpt.fact_change_log (changed_by);

-- "This fact is wrong."
create table horsegpt.fact_disputes (
  id uuid primary key default gen_random_uuid(),
  fact_id uuid not null references horsegpt.known_facts (id),
  opened_by uuid references auth.users (id) on delete set null,
  reason text not null check (char_length(btrim(reason)) between 3 and 1000),
  evidence_url text check (evidence_url is null or (evidence_url ~ '^https?://[^ ]+$' and char_length(evidence_url) <= 1000)),
  fact_status_before text not null,
  status text not null default 'open' check (status in ('open', 'upheld', 'corrected', 'rejected')),
  resolution_note text check (resolution_note is null or char_length(resolution_note) <= 1000),
  corrected_fact_id uuid references horsegpt.known_facts (id),
  resolved_by uuid references auth.users (id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index fact_disputes_one_open on horsegpt.fact_disputes (fact_id, opened_by) where status = 'open';
create index fact_disputes_opened_by_idx on horsegpt.fact_disputes (opened_by, created_at desc);
create index fact_disputes_open_idx on horsegpt.fact_disputes (created_at) where status = 'open';
create index fact_disputes_resolved_by_idx on horsegpt.fact_disputes (resolved_by);
create index fact_disputes_corrected_idx on horsegpt.fact_disputes (corrected_fact_id);

-- Which saved answers used which facts and pages.
create table horsegpt.answer_cache_deps (
  id uuid primary key default gen_random_uuid(),
  cache_id uuid not null references horsegpt.answer_cache (id) on delete cascade,
  fact_id uuid references horsegpt.known_facts (id),
  source_id uuid references horsegpt.web_sources (id),
  created_at timestamptz not null default now(),
  constraint answer_cache_deps_one check (fact_id is not null or source_id is not null),
  constraint answer_cache_deps_uniq unique nulls not distinct (cache_id, fact_id, source_id)
);
create index answer_cache_deps_fact_idx on horsegpt.answer_cache_deps (fact_id);
create index answer_cache_deps_source_idx on horsegpt.answer_cache_deps (source_id);

-- One row per lookup outcome.
create table horsegpt.research_log (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('db_hit', 'source_reuse', 'web_search', 'fetch')),
  cost_usd numeric(10, 5) not null default 0 check (cost_usd >= 0),
  conversation_id uuid,                                       -- loose: horsegpt_lockbox.conversations(id)
  user_id uuid references auth.users (id) on delete set null, -- who asked (null = server work)
  subject_kind text check (subject_kind is null or char_length(subject_kind) <= 30),
  subject_ref text check (subject_ref is null or char_length(subject_ref) <= 160),
  created_at timestamptz not null default now()
);
create index research_log_created_idx on horsegpt.research_log (created_at);
create index research_log_user_idx on horsegpt.research_log (user_id, created_at) where user_id is not null;

-- Cost of one paid web search, used by the savings report (admins can change it in system settings).
insert into horsegpt.system_settings (key, value, is_public, owner_only, description)
values ('research_cost_per_search_usd', '0.005'::jsonb, false, false,
        'Estimated cost in US dollars of one paid web search; the research savings report multiplies reuses by it.')
on conflict (key) do nothing;

-- ===========================================================================
-- 2. HELPERS
-- ===========================================================================

create or replace function horsegpt.research_refresh_at(p_class text)
returns timestamptz language sql stable security definer set search_path = '' as $$
  select case when r.ttl is null then null else now() + r.ttl end
    from horsegpt.refresh_rules r where r.refresh_class = coalesce(p_class, 'other');
$$;

create or replace function horsegpt.research_cost_per_search()
returns numeric language sql stable security definer set search_path = '' as $$
  select coalesce((select (s.value #>> '{}')::numeric from horsegpt.system_settings s
                    where s.key = 'research_cost_per_search_usd' and jsonb_typeof(s.value) = 'number'), 0.005);
$$;

-- May the signed-in member see this fact? Not retired; nothing on the suppression list; nothing tied to a youth rider page.
create or replace function horsegpt.known_fact_visible(p_status text, p_kind text, p_ref text, p_animal uuid, p_event uuid,
                                                       p_rider uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and p_status <> 'retired'
    and (p_rider is null or not exists (select 1 from horsegpt.profiles p where p.id = p_rider and p.is_minor))
    and not horsegpt.is_suppressed('rider_profile', p_rider::text)
    and not (p_kind = 'person' and (horsegpt.is_suppressed('rider_name', p_ref) or horsegpt.is_suppressed('rider_profile', p_ref)))
    and not (p_kind = 'horse' and (horsegpt.is_suppressed('registry_horse', p_ref) or horsegpt.is_suppressed('horse_name', p_ref)
                                   or horsegpt.is_suppressed('animal', p_ref)))
    and not horsegpt.is_suppressed('animal', p_animal::text)
    and not (p_kind = 'event' and horsegpt.is_suppressed('event', p_ref))
    and not horsegpt.is_suppressed('event', p_event::text)
    and not (p_kind = 'result' and horsegpt.is_suppressed('result', p_ref));
$$;

-- Refuse a change (append-only log, never-deleted facts).
create or replace function horsegpt.research_refuse_change()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'HG_APPEND_ONLY: % rows cannot be changed or deleted', tg_table_name using errcode = '42501';
end $$;

create trigger fact_change_log_no_update before update or delete on horsegpt.fact_change_log
  for each row execute function horsegpt.research_refuse_change();
create trigger fact_change_log_no_truncate before truncate on horsegpt.fact_change_log
  for each statement execute function horsegpt.research_refuse_change();
create trigger known_facts_no_delete before delete on horsegpt.known_facts
  for each row execute function horsegpt.research_refuse_change();
create trigger known_facts_no_truncate before truncate on horsegpt.known_facts
  for each statement execute function horsegpt.research_refuse_change();

-- Log every insert and every status/value change. The reason comes from the calling function.
create or replace function horsegpt.known_facts_log()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid());
        v_actor text := case when v_uid is null then 'service' when horsegpt.is_admin() then 'admin' else 'member' end;
        v_reason text := left(nullif(current_setting('horsegpt.fact_reason', true), ''), 1000);
begin
  if tg_op = 'INSERT' then
    insert into horsegpt.fact_change_log (fact_id, action, new_status, new_value, reason, changed_by, actor)
    values (new.id, 'insert', new.status, new.value, v_reason, v_uid, v_actor);
  elsif new.status is distinct from old.status or new.value is distinct from old.value then
    insert into horsegpt.fact_change_log (fact_id, action, old_status, new_status, old_value, new_value, reason, changed_by, actor)
    values (new.id,
            case when new.status is distinct from old.status and new.value is distinct from old.value then 'status_value'
                 when new.value is distinct from old.value then 'value' else 'status' end,
            old.status, new.status,
            case when new.value is distinct from old.value then old.value end,
            case when new.value is distinct from old.value then new.value end,
            v_reason, v_uid, v_actor);
  end if;
  return null;
end $$;
create trigger known_facts_log after insert or update on horsegpt.known_facts
  for each row execute function horsegpt.known_facts_log();

-- A fact's value or status changed: every saved answer that used it expires now.
create or replace function horsegpt.known_facts_expire_cache()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt.answer_cache c set expires_at = now()
   where c.expires_at > now()
     and c.id in (select d.cache_id from horsegpt.answer_cache_deps d where d.fact_id = new.id);
  return null;
end $$;
create trigger known_facts_expire_cache after update of value, status on horsegpt.known_facts
  for each row when (new.value is distinct from old.value or new.status is distinct from old.status)
  execute function horsegpt.known_facts_expire_cache();

-- A page's content changed: answers that used the page, or a fact read from it, expire now.
create or replace function horsegpt.web_sources_expire_cache()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt.answer_cache c set expires_at = now()
   where c.expires_at > now()
     and c.id in (select d.cache_id from horsegpt.answer_cache_deps d
                   where d.source_id = new.id
                      or d.fact_id in (select k.id from horsegpt.known_facts k where k.source_id = new.id)
                      or d.fact_id in (select s.fact_id from horsegpt.known_fact_sources s where s.source_id = new.id));
  return null;
end $$;
create trigger web_sources_expire_cache after update of content_sha256 on horsegpt.web_sources
  for each row when (new.content_sha256 is distinct from old.content_sha256)
  execute function horsegpt.web_sources_expire_cache();

-- The existing fact review queue decides a conflict: approved -> official, rejected -> retired.
create or replace function horsegpt.fact_proposals_to_known_facts()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('horsegpt.fact_reason', 'fact review: ' || new.status, true);
  if new.status = 'added' then
    update horsegpt.known_facts k set status = 'official'
     where k.proposal_id = new.id and k.status in ('pending', 'disputed');
  elsif new.status = 'rejected' then
    update horsegpt.known_facts k set status = 'retired'
     where k.proposal_id = new.id and k.status <> 'retired';
  end if;
  perform set_config('horsegpt.fact_reason', '', true);
  return null;
end $$;
create trigger fact_proposals_to_known_facts after update of status on horsegpt.fact_proposals
  for each row when (new.status is distinct from old.status and new.status in ('added', 'rejected'))
  execute function horsegpt.fact_proposals_to_known_facts();

-- ===========================================================================
-- 3. SERVER FUNCTIONS (service role only; the research worker calls these)
-- ===========================================================================

create or replace function horsegpt.svc_research_log(p_kind text, p_cost_usd numeric default 0, p_conversation uuid default null,
                                                     p_user uuid default null, p_subject_kind text default null,
                                                     p_subject_ref text default null)
returns bigint language plpgsql volatile security definer set search_path = '' as $$
declare v_id bigint;
begin
  if (select auth.uid()) is not null then raise exception 'Server only' using errcode = '42501'; end if;
  insert into horsegpt.research_log (kind, cost_usd, conversation_id, user_id, subject_kind, subject_ref)
  values (p_kind, coalesce(p_cost_usd, 0), p_conversation, p_user, left(p_subject_kind, 30), left(p_subject_ref, 160))
  returning id into v_id;
  return v_id;
end $$;

-- Was this same search already paid for and still inside its reuse window? Returns its page ids (or nothing).
create or replace function horsegpt.svc_search_seen(p_query text, p_provider text default null, p_conversation uuid default null)
returns table (source_id uuid)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare v_ids uuid[];
begin
  if (select auth.uid()) is not null then raise exception 'Server only' using errcode = '42501'; end if;
  select w.source_ids into v_ids from horsegpt.web_searches w
   where w.query_hash = horsegpt.research_query_hash(p_query)
     and (p_provider is null or w.provider = p_provider)
     and w.reuse_until > now()
   order by w.searched_at desc limit 1;
  if v_ids is null then return; end if;
  update horsegpt.web_sources s set times_used = least(s.times_used + 1, 2000000000) where s.id = any (v_ids);
  insert into horsegpt.research_log (kind, cost_usd, conversation_id) values ('source_reuse', 0, p_conversation);
  return query select s.id from unnest(v_ids) with ordinality u(id, ord)
                 join horsegpt.web_sources s on s.id = u.id order by u.ord;
end $$;

-- Record a paid search and the pages it returned. Reuse window: default 1 day, at most 30 days.
create or replace function horsegpt.svc_search_record(p_query text, p_provider text, p_source_ids uuid[],
                                                      p_result_count int default null, p_reuse interval default interval '1 day',
                                                      p_cost_usd numeric default null, p_conversation uuid default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid;
begin
  if (select auth.uid()) is not null then raise exception 'Server only' using errcode = '42501'; end if;
  insert into horsegpt.web_searches (query_hash, query, provider, source_ids, result_count, reuse_until)
  values (horsegpt.research_query_hash(p_query), left(btrim(p_query), 500), p_provider, coalesce(p_source_ids, '{}'),
          coalesce(p_result_count, cardinality(coalesce(p_source_ids, '{}'))),
          now() + greatest(least(coalesce(p_reuse, interval '1 day'), interval '30 days'), interval '0'))
  returning id into v_id;
  insert into horsegpt.research_log (kind, cost_usd, conversation_id)
  values ('web_search', coalesce(p_cost_usd, horsegpt.research_cost_per_search()), p_conversation);
  return v_id;
end $$;

-- Record a fetched (or re-checked) page. Unchanged content (same fingerprint, or none given after a
-- "not modified" answer) only moves last_checked_at / next_check_at. Changed content expires dependent answers.
create or replace function horsegpt.svc_source_upsert(p_url text, p_title text default null, p_publisher text default null,
                                                      p_content_sha256 text default null, p_etag text default null,
                                                      p_last_modified text default null, p_http_status smallint default null,
                                                      p_refresh_class text default null, p_snippet text default null,
                                                      p_trust_rank smallint default null, p_cost_usd numeric default 0,
                                                      p_conversation uuid default null)
returns table (source_id uuid, changed boolean)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare v_url text := horsegpt.research_url_canonical(p_url);
        s horsegpt.web_sources%rowtype; v_class text; v_hash text := lower(nullif(btrim(p_content_sha256), ''));
begin
  if (select auth.uid()) is not null then raise exception 'Server only' using errcode = '42501'; end if;
  if v_url is null or v_url !~ '^https?://' then raise exception 'HG_BAD_URL: not a web address' using errcode = '22023'; end if;
  insert into horsegpt.research_log (kind, cost_usd, conversation_id) values ('fetch', coalesce(p_cost_usd, 0), p_conversation);
  select * into s from horsegpt.web_sources w where w.url_canonical = v_url for update;
  if not found then
    v_class := coalesce(p_refresh_class, 'other');
    insert into horsegpt.web_sources (url_canonical, domain, title, publisher, content_sha256, etag, last_modified, http_status,
                                      refresh_class, next_check_at, trust_rank, snippet)
    values (v_url, horsegpt.research_url_domain(v_url), left(p_title, 300), left(p_publisher, 200), v_hash, p_etag,
            p_last_modified, p_http_status, v_class, horsegpt.research_refresh_at(v_class), coalesce(p_trust_rank, 2),
            left(p_snippet, 2000))
    returning id into s.id;
    return query select s.id, true;
    return;
  end if;
  v_class := coalesce(p_refresh_class, s.refresh_class);
  if v_hash is null or v_hash = s.content_sha256 then
    update horsegpt.web_sources w set last_checked_at = now(), next_check_at = horsegpt.research_refresh_at(v_class),
           refresh_class = v_class, etag = coalesce(p_etag, w.etag), last_modified = coalesce(p_last_modified, w.last_modified),
           http_status = coalesce(p_http_status, w.http_status), trust_rank = coalesce(p_trust_rank, w.trust_rank)
     where w.id = s.id;
    return query select s.id, false;
  else
    update horsegpt.web_sources w set last_checked_at = now(), next_check_at = horsegpt.research_refresh_at(v_class),
           refresh_class = v_class, content_sha256 = v_hash, etag = p_etag, last_modified = p_last_modified,
           http_status = coalesce(p_http_status, w.http_status), title = coalesce(left(p_title, 300), w.title),
           publisher = coalesce(left(p_publisher, 200), w.publisher), snippet = coalesce(left(p_snippet, 2000), w.snippet),
           trust_rank = coalesce(p_trust_rank, w.trust_rank)
     where w.id = s.id;
    return query select s.id, true;
  end if;
end $$;

-- Record one fact. Outcomes:
--   'new'        first time we see this value for this subject and field
--   'confirmed'  the same value again (another page = sources_count + 1; 2+ different sites lifts trust to 3)
--   'conflict'   a different value than the best one we hold: if the best one's trust is 2+ levels higher the new one
--                is kept as 'pending'; otherwise both become 'disputed' and a fact_proposals row (status 'review')
--                goes to the existing admin review queue
--   'retired'    this exact value from this exact page was retired by an admin earlier; nothing changes
create or replace function horsegpt.svc_fact_record(p_subject_kind text, p_subject_ref text, p_field text, p_value text,
                                                    p_unit text default null, p_as_of date default null,
                                                    p_source_id uuid default null, p_quote text default null,
                                                    p_confidence numeric default null, p_trust_level smallint default 2,
                                                    p_refresh_class text default null, p_created_via text default 'research',
                                                    p_proposal_id uuid default null)
returns table (fact_id uuid, outcome text)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare v_ref text := btrim(coalesce(p_subject_ref, ''));
        v_norm text := lower(btrim(regexp_replace(coalesce(p_value, ''), '\s+', ' ', 'g')));
        v_trust smallint := coalesce(p_trust_level, 2);
        v_class text := coalesce(p_refresh_class, 'other');
        v_same horsegpt.known_facts%rowtype; v_best horsegpt.known_facts%rowtype;
        v_animal uuid; v_event uuid; v_rider uuid; v_id uuid; v_prop uuid; v_url text; v_domains int; v_count int;
        v_is_uuid boolean;
begin
  if (select auth.uid()) is not null then raise exception 'Server only' using errcode = '42501'; end if;
  if v_ref = '' then raise exception 'HG_BAD_SUBJECT: subject_ref is required' using errcode = '22023'; end if;
  if v_trust not between 1 and 5 then raise exception 'HG_BAD_TRUST: trust level is 1 to 5' using errcode = '22023'; end if;
  if p_created_via = 'research' and p_source_id is null then
    raise exception 'HG_NO_SOURCE: a researched fact needs its web page' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('known_facts:' || p_subject_kind || ':' || v_ref || ':' || coalesce(p_field, '')));
  v_is_uuid := v_ref ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';

  -- resolve links
  if p_subject_kind = 'horse' then
    select l.animal_id into v_animal from horsegpt.horse_links l where l.registry_horse_id = v_ref;
    if v_animal is null and v_is_uuid then select a.id into v_animal from horsegpt.animals a where a.id = v_ref::uuid; end if;
  elsif p_subject_kind = 'event' and v_is_uuid then
    select e.id into v_event from horsegpt.events e where e.id = v_ref::uuid;
  elsif p_subject_kind = 'person' then
    if v_is_uuid then select p.id into v_rider from horsegpt.profiles p where p.id = v_ref::uuid and p.kind = 'rider'; end if;
    if v_rider is null then select p.id into v_rider from horsegpt.profiles p where p.slug = lower(v_ref) and p.kind = 'rider'; end if;
  end if;

  -- same value already held?
  select * into v_same from horsegpt.known_facts k
   where k.subject_kind = p_subject_kind and k.subject_ref = v_ref and k.field = p_field and k.value_norm = v_norm
     and k.status <> 'retired'
   order by k.trust_level desc, k.created_at limit 1;
  if found then
    if p_source_id is not null then
      insert into horsegpt.known_fact_sources (fact_id, source_id, quote) values (v_same.id, p_source_id, left(p_quote, 500))
      on conflict do nothing;
      update horsegpt.web_sources s set times_used = least(s.times_used + 1, 2000000000) where s.id = p_source_id;
    end if;
    select count(*), count(distinct w.domain) into v_count, v_domains
      from horsegpt.known_fact_sources s join horsegpt.web_sources w on w.id = s.source_id where s.fact_id = v_same.id;
    update horsegpt.known_facts k
       set sources_count = greatest(v_count, k.sources_count),
           trust_level = greatest(k.trust_level, v_trust, case when v_domains >= 2 then 3 else 1 end),
           last_confirmed_at = now(),
           refresh_after = horsegpt.research_refresh_at(k.refresh_class),
           as_of = coalesce(p_as_of, k.as_of)
     where k.id = v_same.id;
    return query select v_same.id, 'confirmed'::text;
    return;
  end if;

  -- exact row retired earlier (same page, same value): leave it retired
  select k.id into v_id from horsegpt.known_facts k
   where k.subject_kind = p_subject_kind and k.subject_ref = v_ref and k.field = p_field and k.value_norm = v_norm
     and k.source_id is not distinct from p_source_id and k.status = 'retired';
  if found then return query select v_id, 'retired'::text; return; end if;

  -- best other value held for this subject and field
  select * into v_best from horsegpt.known_facts k
   where k.subject_kind = p_subject_kind and k.subject_ref = v_ref and k.field = p_field and k.status <> 'retired'
   order by k.trust_level desc, k.sources_count desc, k.last_confirmed_at desc limit 1;

  if v_best.id is null then
    perform set_config('horsegpt.fact_reason', 'new fact', true);
    insert into horsegpt.known_facts (subject_kind, subject_ref, animal_id, event_id, rider_profile_id, field, value, unit, as_of,
                                      source_id, quote, confidence, trust_level, status, refresh_class, refresh_after,
                                      proposal_id, created_via)
    values (p_subject_kind, v_ref, v_animal, v_event, v_rider, p_field, btrim(p_value), p_unit, p_as_of, p_source_id,
            left(p_quote, 500), p_confidence, v_trust, case when v_trust = 1 then 'pending' else 'official' end, v_class,
            horsegpt.research_refresh_at(v_class), p_proposal_id, coalesce(p_created_via, 'research'))
    returning id into v_id;
    if p_source_id is not null then
      insert into horsegpt.known_fact_sources (fact_id, source_id, quote) values (v_id, p_source_id, left(p_quote, 500));
      update horsegpt.web_sources s set times_used = least(s.times_used + 1, 2000000000) where s.id = p_source_id;
    end if;
    perform set_config('horsegpt.fact_reason', '', true);
    return query select v_id, 'new'::text;
    return;
  end if;

  -- conflict
  if v_best.trust_level >= v_trust + 2 then
    perform set_config('horsegpt.fact_reason', 'conflicts with a fact 2+ trust levels higher; kept as pending', true);
    insert into horsegpt.known_facts (subject_kind, subject_ref, animal_id, event_id, rider_profile_id, field, value, unit, as_of,
                                      source_id, quote, confidence, trust_level, status, refresh_class, refresh_after,
                                      proposal_id, created_via)
    values (p_subject_kind, v_ref, v_animal, v_event, v_rider, p_field, btrim(p_value), p_unit, p_as_of, p_source_id,
            left(p_quote, 500), p_confidence, v_trust, 'pending', v_class, horsegpt.research_refresh_at(v_class),
            p_proposal_id, coalesce(p_created_via, 'research'))
    returning id into v_id;
  else
    select w.url_canonical into v_url from horsegpt.web_sources w where w.id = p_source_id;
    if p_proposal_id is null then
      insert into horsegpt.fact_proposals (job_id, subject_kind, subject_ref, field, value, source_url, quote, confidence,
                                           sources_count, registry_match, status)
      values (null, case when p_subject_kind = 'organization' then 'other' else p_subject_kind end, left(v_ref, 120), p_field,
              left(btrim(p_value), 1000), case when char_length(v_url) <= 1000 then v_url end, left(p_quote, 1000), p_confidence,
              1, v_trust >= 5, 'review')
      returning id into v_prop;
    else
      v_prop := p_proposal_id;
      update horsegpt.fact_proposals f set status = 'review' where f.id = v_prop and f.status <> 'review';
    end if;
    perform set_config('horsegpt.fact_reason', 'two sources disagree; sent to fact review', true);
    update horsegpt.known_facts k set status = 'disputed' where k.id = v_best.id and k.status <> 'disputed';
    insert into horsegpt.known_facts (subject_kind, subject_ref, animal_id, event_id, rider_profile_id, field, value, unit, as_of,
                                      source_id, quote, confidence, trust_level, status, refresh_class, refresh_after,
                                      proposal_id, created_via)
    values (p_subject_kind, v_ref, v_animal, v_event, v_rider, p_field, btrim(p_value), p_unit, p_as_of, p_source_id,
            left(p_quote, 500), p_confidence, v_trust, 'disputed', v_class, horsegpt.research_refresh_at(v_class),
            v_prop, coalesce(p_created_via, 'research'))
    returning id into v_id;
  end if;
  if p_source_id is not null then
    insert into horsegpt.known_fact_sources (fact_id, source_id, quote) values (v_id, p_source_id, left(p_quote, 500));
    update horsegpt.web_sources s set times_used = least(s.times_used + 1, 2000000000) where s.id = p_source_id;
  end if;
  perform set_config('horsegpt.fact_reason', '', true);
  return query select v_id, 'conflict'::text;
end $$;

-- Remember which facts and pages a saved answer used (so it expires when they change).
create or replace function horsegpt.svc_cache_link(p_cache uuid, p_fact_ids uuid[] default null, p_source_ids uuid[] default null)
returns int language plpgsql volatile security definer set search_path = '' as $$
declare v_n int := 0; v_m int := 0;
begin
  if (select auth.uid()) is not null then raise exception 'Server only' using errcode = '42501'; end if;
  if not exists (select 1 from horsegpt.answer_cache c where c.id = p_cache) then
    raise exception 'HG_NOT_FOUND: no such cached answer' using errcode = '22023';
  end if;
  insert into horsegpt.answer_cache_deps (cache_id, fact_id)
  select p_cache, k.id from horsegpt.known_facts k where k.id = any (coalesce(p_fact_ids, '{}'))
  on conflict do nothing;
  get diagnostics v_n = row_count;
  insert into horsegpt.answer_cache_deps (cache_id, source_id)
  select p_cache, s.id from horsegpt.web_sources s where s.id = any (coalesce(p_source_ids, '{}'))
  on conflict do nothing;
  get diagnostics v_m = row_count;
  update horsegpt.web_sources s set times_used = least(s.times_used + 1, 2000000000)
   where s.id = any (coalesce(p_source_ids, '{}'));
  return v_n + v_m;
end $$;

-- Pages due for a re-check (the worker calls this on its own schedule; no pg_cron job needed).
create or replace function horsegpt.svc_due_refresh(p_limit int default 100)
returns table (source_id uuid, url_canonical text, etag text, last_modified text, content_sha256 text, refresh_class text,
               next_check_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if (select auth.uid()) is not null then raise exception 'Server only' using errcode = '42501'; end if;
  return query
  select s.id, s.url_canonical, s.etag, s.last_modified, s.content_sha256, s.refresh_class, s.next_check_at
    from horsegpt.web_sources s
   where s.next_check_at is not null and s.next_check_at <= now()
   order by s.next_check_at
   limit least(greatest(coalesce(p_limit, 100), 1), 1000);
end $$;

-- ===========================================================================
-- 4. MEMBER AND ADMIN FUNCTIONS
-- ===========================================================================

-- What do we already know? One row per field: the best value (highest trust, then most sources, then most
-- recently confirmed; retired never), how many other values exist, and whether it is still fresh.
-- subject_ref may also be our own horse id: facts stored under the horse's registry id are found too.
create or replace function horsegpt.research_lookup(p_subject_kind text, p_subject_ref text, p_fields text[] default null)
returns table (field text, value text, unit text, other_values int, trust_level smallint, status text, fresh boolean,
               as_of date, sources_count int, source_url text, source_title text, fact_id uuid)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare v_me uuid := (select auth.uid()); v_ref text := btrim(coalesce(p_subject_ref, '')); v_rows int;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  return query
  with v as (
    select k.* from horsegpt.known_facts k
     where k.subject_kind = p_subject_kind
       and (k.subject_ref = v_ref or (p_subject_kind = 'horse' and k.animal_id::text = v_ref))
       and (p_fields is null or k.field = any (p_fields))
       and k.status <> 'retired'
       and (horsegpt.is_admin()
            or horsegpt.known_fact_visible(k.status, k.subject_kind, k.subject_ref, k.animal_id, k.event_id, k.rider_profile_id))
  ), r as (
    select v.*, row_number() over (partition by v.field
                                   order by v.trust_level desc, v.sources_count desc, v.last_confirmed_at desc, v.id) rn,
           (select count(distinct v2.value_norm) from v v2 where v2.field = v.field)::int - 1 others
      from v
  )
  select r.field, r.value, r.unit, r.others, r.trust_level, r.status,
         (r.refresh_after is null or r.refresh_after > now()), r.as_of, r.sources_count, s.url_canonical, s.title, r.id
    from r left join horsegpt.web_sources s on s.id = r.source_id
   where r.rn = 1
   order by r.field;
  get diagnostics v_rows = row_count;
  -- log one db_hit per lookup that found something; at most 200 logged per member per day (the lookup keeps working)
  if v_rows > 0 and (select count(*) from horsegpt.research_log l
                      where l.user_id = v_me and l.kind = 'db_hit' and l.created_at > now() - interval '1 day') < 200 then
    insert into horsegpt.research_log (kind, cost_usd, user_id, subject_kind, subject_ref)
    values ('db_hit', 0, v_me, left(p_subject_kind, 30), left(v_ref, 160));
  end if;
end $$;

-- "This fact is wrong." One open dispute per member per fact; 20 a day (admins unlimited).
create or replace function horsegpt.fact_dispute(p_fact uuid, p_reason text, p_evidence_url text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); f horsegpt.known_facts%rowtype; v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into f from horsegpt.known_facts k where k.id = p_fact for update;
  if not found or not (horsegpt.is_admin()
                       or horsegpt.known_fact_visible(f.status, f.subject_kind, f.subject_ref, f.animal_id, f.event_id,
                                                      f.rider_profile_id)) then
    raise exception 'HG_NOT_FOUND: no such fact' using errcode = '22023';
  end if;
  if f.status = 'retired' then raise exception 'HG_NOT_FOUND: no such fact' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'HG_REASON: say why the fact is wrong' using errcode = '22023';
  end if;
  if exists (select 1 from horsegpt.fact_disputes d where d.fact_id = p_fact and d.opened_by = v_me and d.status = 'open') then
    raise exception 'HG_ALREADY_OPEN: you already have an open dispute on this fact' using errcode = '23505';
  end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt.fact_disputes d
       where d.opened_by = v_me and d.created_at > now() - interval '1 day') >= 20 then
    raise exception 'HG_DISPUTE_LIMIT: 20 disputes a day' using errcode = '54000';
  end if;
  insert into horsegpt.fact_disputes (fact_id, opened_by, reason, evidence_url, fact_status_before)
  values (p_fact, v_me, btrim(p_reason), nullif(btrim(coalesce(p_evidence_url, '')), ''), f.status)
  returning id into v_id;
  if f.status <> 'disputed' then
    perform set_config('horsegpt.fact_reason', 'member dispute ' || v_id::text, true);
    update horsegpt.known_facts k set status = 'disputed' where k.id = p_fact;
    perform set_config('horsegpt.fact_reason', '', true);
  end if;
  return v_id;
end $$;

-- Admin decides a dispute (and every other open dispute on the same fact):
--   upheld     the fact stands; status 'upheld'
--   corrected  a new fact with p_new_value replaces it (status 'corrected', supersedes the old one, which is retired)
--   rejected   the dispute is thrown out; the fact goes back to the status it had before the first open dispute
-- Returns the fact that now stands.
create or replace function horsegpt.admin_fact_resolve(p_dispute uuid, p_outcome text, p_new_value text default null,
                                                       p_note text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare d horsegpt.fact_disputes%rowtype; f horsegpt.known_facts%rowtype; v_new uuid; v_before text;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can resolve disputes' using errcode = '42501'; end if;
  if p_outcome is null or p_outcome not in ('upheld', 'corrected', 'rejected') then
    raise exception 'HG_BAD_OUTCOME: upheld, corrected or rejected' using errcode = '22023';
  end if;
  select * into d from horsegpt.fact_disputes x where x.id = p_dispute for update;
  if not found or d.status <> 'open' then raise exception 'HG_NOT_OPEN: no open dispute' using errcode = '22023'; end if;
  select * into f from horsegpt.known_facts k where k.id = d.fact_id for update;
  perform set_config('horsegpt.fact_reason', left('dispute ' || p_outcome || coalesce(': ' || p_note, ''), 1000), true);
  if p_outcome = 'upheld' then
    update horsegpt.known_facts k set status = 'upheld' where k.id = f.id;
    v_new := f.id;
  elsif p_outcome = 'corrected' then
    if char_length(btrim(coalesce(p_new_value, ''))) = 0 then
      raise exception 'HG_NEW_VALUE: give the corrected value' using errcode = '22023';
    end if;
    update horsegpt.known_facts k set status = 'retired' where k.id = f.id;
    insert into horsegpt.known_facts (subject_kind, subject_ref, animal_id, event_id, rider_profile_id, field, value, unit, as_of,
                                      source_id, quote, confidence, trust_level, status, refresh_class, refresh_after,
                                      supersedes_id, appeal_ref, created_via)
    values (f.subject_kind, f.subject_ref, f.animal_id, f.event_id, f.rider_profile_id, f.field, btrim(p_new_value), f.unit,
            current_date, null, null, null, greatest(f.trust_level, 3), 'corrected', f.refresh_class, null,
            f.id, f.appeal_ref, 'admin')
    returning id into v_new;
  else
    select x.fact_status_before into v_before from horsegpt.fact_disputes x
     where x.fact_id = f.id and x.status = 'open' order by x.created_at limit 1;
    update horsegpt.known_facts k set status = coalesce(v_before, 'official') where k.id = f.id;
    v_new := f.id;
  end if;
  update horsegpt.fact_disputes x set status = p_outcome, resolution_note = left(p_note, 1000),
         corrected_fact_id = case when p_outcome = 'corrected' then v_new end,
         resolved_by = (select auth.uid()), resolved_at = now()
   where x.fact_id = f.id and x.status = 'open';
  perform set_config('horsegpt.fact_reason', '', true);
  return v_new;
end $$;

-- Admin sets a fact's status directly (for example 'final', or 'retired' to hide it). A reason is required.
create or replace function horsegpt.admin_fact_set_status(p_fact uuid, p_status text, p_reason text)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can change a fact''s status' using errcode = '42501'; end if;
  if p_status is null or p_status not in ('pending', 'official', 'disputed', 'corrected', 'upheld', 'final', 'retired') then
    raise exception 'HG_BAD_STATUS: unknown status' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'HG_REASON: give a reason' using errcode = '22023'; end if;
  perform set_config('horsegpt.fact_reason', left('admin: ' || btrim(p_reason), 1000), true);
  update horsegpt.known_facts k set status = p_status where k.id = p_fact;
  if not found then raise exception 'HG_NOT_FOUND: no such fact' using errcode = '22023'; end if;
  perform set_config('horsegpt.fact_reason', '', true);
end $$;

-- Money saved per day: every answer from our own fact book and every reused search is a search we did not pay for.
create or replace function horsegpt.admin_research_savings(p_from date default null, p_to date default null)
returns table (day date, db_hits int, source_reuses int, web_searches int, fetches int, spend_usd numeric,
               estimated_saved_usd numeric)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare v_from date := coalesce(p_from, current_date - 29); v_to date := coalesce(p_to, current_date);
        v_cost numeric := horsegpt.research_cost_per_search();
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can see research savings' using errcode = '42501'; end if;
  if v_to < v_from or v_to - v_from > 366 then raise exception 'HG_RANGE: up to one year' using errcode = '22023'; end if;
  return query
  select l.created_at::date,
         count(*) filter (where l.kind = 'db_hit')::int,
         count(*) filter (where l.kind = 'source_reuse')::int,
         count(*) filter (where l.kind = 'web_search')::int,
         count(*) filter (where l.kind = 'fetch')::int,
         coalesce(sum(l.cost_usd), 0)::numeric,
         (count(*) filter (where l.kind in ('db_hit', 'source_reuse')) * v_cost)::numeric
    from horsegpt.research_log l
   where l.created_at >= v_from and l.created_at < v_to + 1
   group by 1 order by 1;
end $$;

-- ===========================================================================
-- 5. ROW-LEVEL SECURITY
-- ===========================================================================
alter table horsegpt.refresh_rules enable row level security;       alter table horsegpt.refresh_rules force row level security;
alter table horsegpt.web_sources enable row level security;         alter table horsegpt.web_sources force row level security;
alter table horsegpt.web_searches enable row level security;        alter table horsegpt.web_searches force row level security;
alter table horsegpt.known_facts enable row level security;         alter table horsegpt.known_facts force row level security;
alter table horsegpt.known_fact_sources enable row level security;  alter table horsegpt.known_fact_sources force row level security;
alter table horsegpt.fact_change_log enable row level security;     alter table horsegpt.fact_change_log force row level security;
alter table horsegpt.fact_disputes enable row level security;       alter table horsegpt.fact_disputes force row level security;
alter table horsegpt.answer_cache_deps enable row level security;   alter table horsegpt.answer_cache_deps force row level security;
alter table horsegpt.research_log enable row level security;        alter table horsegpt.research_log force row level security;

create policy refresh_rules_select on horsegpt.refresh_rules for select to authenticated using (horsegpt.is_member());
create policy refresh_rules_admin_insert on horsegpt.refresh_rules for insert to authenticated with check (horsegpt.is_admin());
create policy refresh_rules_admin_update on horsegpt.refresh_rules for update to authenticated
  using (horsegpt.is_admin()) with check (horsegpt.is_admin());

create policy web_sources_select on horsegpt.web_sources for select to authenticated using (horsegpt.is_member());

create policy web_searches_admin_select on horsegpt.web_searches for select to authenticated using (horsegpt.is_admin());

create policy known_facts_select on horsegpt.known_facts for select to authenticated
  using (horsegpt.is_admin()
         or horsegpt.known_fact_visible(status, subject_kind, subject_ref, animal_id, event_id, rider_profile_id));

create policy known_fact_sources_select on horsegpt.known_fact_sources for select to authenticated
  using (exists (select 1 from horsegpt.known_facts k where k.id = fact_id));

create policy fact_change_log_admin_select on horsegpt.fact_change_log for select to authenticated using (horsegpt.is_admin());

create policy fact_disputes_select on horsegpt.fact_disputes for select to authenticated
  using (opened_by = (select auth.uid()) or horsegpt.is_admin());

create policy answer_cache_deps_admin_select on horsegpt.answer_cache_deps for select to authenticated using (horsegpt.is_admin());

create policy research_log_admin_select on horsegpt.research_log for select to authenticated using (horsegpt.is_admin());

-- ===========================================================================
-- 6. GRANTS (RLS still decides rows). anon gets nothing. All writes go through the functions above.
-- ===========================================================================
revoke all on horsegpt.refresh_rules, horsegpt.web_sources, horsegpt.web_searches, horsegpt.known_facts,
  horsegpt.known_fact_sources, horsegpt.fact_change_log, horsegpt.fact_disputes, horsegpt.answer_cache_deps,
  horsegpt.research_log from public, anon, authenticated, service_role;
grant select, insert (refresh_class, ttl, note), update (ttl, note) on horsegpt.refresh_rules to authenticated;
grant select on horsegpt.web_sources, horsegpt.web_searches, horsegpt.known_facts, horsegpt.known_fact_sources,
  horsegpt.fact_change_log, horsegpt.fact_disputes, horsegpt.answer_cache_deps, horsegpt.research_log to authenticated;
grant select on horsegpt.refresh_rules, horsegpt.web_sources, horsegpt.web_searches, horsegpt.known_facts,
  horsegpt.known_fact_sources, horsegpt.fact_change_log, horsegpt.fact_disputes, horsegpt.answer_cache_deps,
  horsegpt.research_log to service_role;

do $$
declare r record;
  v_all text[] := array['research_query_hash', 'research_url_canonical', 'research_url_domain', 'research_refresh_at',
    'research_cost_per_search', 'known_fact_visible', 'research_refuse_change', 'known_facts_log', 'known_facts_expire_cache',
    'web_sources_expire_cache', 'fact_proposals_to_known_facts', 'svc_research_log', 'svc_search_seen', 'svc_search_record',
    'svc_source_upsert', 'svc_fact_record', 'svc_cache_link', 'svc_due_refresh', 'research_lookup', 'fact_dispute',
    'admin_fact_resolve', 'admin_fact_set_status', 'admin_research_savings'];
  v_member text[] := array['known_fact_visible', 'research_lookup', 'fact_dispute', 'admin_fact_resolve',
    'admin_fact_set_status', 'admin_research_savings'];
  v_server text[] := array['svc_research_log', 'svc_search_seen', 'svc_search_record', 'svc_source_upsert', 'svc_fact_record',
    'svc_cache_link', 'svc_due_refresh', 'research_query_hash', 'research_url_canonical', 'research_url_domain'];
begin
  for r in select p.oid::regprocedure as f, p.proname from pg_proc p
           where p.pronamespace = 'horsegpt'::regnamespace and p.proname = any (v_all) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', r.f);
    if r.proname = any (v_member) then execute format('grant execute on function %s to authenticated', r.f); end if;
    if r.proname = any (v_server) then execute format('grant execute on function %s to service_role', r.f); end if;
  end loop;
end $$;
