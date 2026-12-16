-- HorseGPT database audit fixes (Dec 16 audit). ONE migration. NOT APPLIED to live: waits for Kinnon's "yes".
-- Tested only on a local copy built from all repo migrations, with 10,000 simulated members.
-- Part 1 runs on HorseGPT APP (lbzgwhyuvgtrixmhymtu). Part 2 (at the bottom, commented out) is the
-- yalls-backend part of the same fix list and must be run in that project, never in this one.
-- Never touches fleet_ops or mail.

begin;

-- 1. Deleting your account works even if you invited people.
--    Before: the "who invited you" guard blocked the database from clearing invited_by, so any member who had
--    invited someone could not delete their account. Now that one automatic change is allowed, and the deleted
--    inviter's id is kept in invited_by_deleted so the commission chain is not lost. The same applies when the
--    invite link itself is removed with the inviter's account.
alter table horsegpt.accounts add column if not exists invited_by_deleted uuid;
create or replace function horsegpt.guard_account_fields() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.user_id is distinct from old.user_id or new.member_no is distinct from old.member_no
     or new.is_18_plus is distinct from old.is_18_plus
     or (new.invite_id is distinct from old.invite_id
         and not (new.invite_id is null and not exists (select 1 from horsegpt.invite_links i where i.id = old.invite_id))) then
    raise exception 'That field cannot be changed' using errcode = '42501';
  end if;
  if new.status is distinct from old.status
     and coalesce(current_setting('horsegpt.allow_status_change', true), 'off') <> 'on' then
    raise exception 'That field cannot be changed' using errcode = '42501';
  end if;
  if new.invited_by is distinct from old.invited_by then
    if new.invited_by is null and old.invited_by is not null
       and not exists (select 1 from auth.users u where u.id = old.invited_by) then
      new.invited_by_deleted := old.invited_by;   -- inviter deleted their account: keep the chain
    elsif coalesce(current_setting('horsegpt.allow_inviter_change', true), 'off') <> 'on' then
      raise exception 'Who invited this member can only be corrected by an admin' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

-- 2. A producer deleting their account no longer deletes everyone's show results and money.
--    Before: events.owner_id cascaded, so the event, its classes, every rider's entries and results went with it.
--    Now the event stays (owner becomes empty) and an admin can hand it to a new producer.
alter table horsegpt.events alter column owner_id drop not null;
alter table horsegpt.events drop constraint if exists events_owner_id_fkey;
alter table horsegpt.events add constraint events_owner_id_fkey
  foreign key (owner_id) references auth.users (id) on delete set null;

-- 3. A class never pays out more than its purse.
--    Before: each place's money was rounded to the nearest cent, so classes paid up to a few cents over the purse.
--    Now each place is rounded down; the leftover cents (at most one per paid place) stay with the show office.
do $$
declare d text := pg_get_functiondef('horsegpt.class_finalize(uuid, boolean)'::regprocedure);
begin
  if position('select round(d.purse_cents' in d) = 0 then raise exception 'class_finalize changed; re-check fix 3'; end if;
  execute replace(d, 'select round(d.purse_cents', 'select floor(d.purse_cents');
end $$;

-- 2b. Deleting an account no longer fails for show producers or riders with entries.
--     Before: the events guard refused the automatic "owner becomes empty" change from fix 2 (13 of 400 deletes failed on
--     the copy), and a rider deleting their account deleted their paid entries, so the show office could not score that
--     class ("show office only"). Now the event and the entry both stay with the owner/rider field empty; the entry keeps
--     the rider and horse names, so the class still runs and pays.
do $$
declare d text := pg_get_functiondef('horsegpt.guard_events()'::regprocedure);
begin
  if position('if new.owner_id is distinct from old.owner_id then' in d) = 0 then raise exception 'guard_events changed; re-check fix 2b'; end if;
  execute replace(d, 'if new.owner_id is distinct from old.owner_id then',
    'if new.owner_id is distinct from old.owner_id
       and not (new.owner_id is null and not exists (select 1 from auth.users u where u.id = old.owner_id)) then');
end $$;
do $$
declare d text := pg_get_functiondef('horsegpt.guard_entries()'::regprocedure);
begin
  if position('or new.entrant_id is distinct from old.entrant_id or' in d) = 0 then raise exception 'guard_entries changed; re-check fix 2b'; end if;
  execute replace(d, 'or new.entrant_id is distinct from old.entrant_id or',
    'or (new.entrant_id is distinct from old.entrant_id
           and not (new.entrant_id is null and not exists (select 1 from auth.users u where u.id = old.entrant_id))) or');
end $$;
alter table horsegpt.entries alter column entrant_id drop not null;
alter table horsegpt.entries drop constraint if exists entries_entrant_id_fkey;
alter table horsegpt.entries add constraint entries_entrant_id_fkey
  foreign key (entrant_id) references auth.users (id) on delete set null;
-- and if an entry really is gone, the show office gets a plain message instead of "show office only"
do $$
declare d text := pg_get_functiondef('horsegpt.office_save_run(uuid,numeric,text,text,numeric,numeric,uuid,text)'::regprocedure);
begin
  if position('if not found or not horsegpt.can_run_event(en.event_id) then' in d) = 0 then raise exception 'office_save_run changed; re-check fix 2b'; end if;
  execute replace(d, 'if not found or not horsegpt.can_run_event(en.event_id) then',
    'if not found then raise exception ''HG_ENTRY_GONE: this entry was removed; refresh the draw'' using errcode = ''P0002''; end if;
  if not horsegpt.can_run_event(en.event_id) then');
end $$;

-- 4. A linked parent can see their teen's messages and activity (Kinnon, Dec 16 07:25Z, correction MINORS-1).
--    Teens follow and are followed like everyone else (no hiding). Safety = the parent linked at sign-up can read the
--    teen's direct messages and group chat posts and see who they follow, who follows them and what they post.
--    Read only; every look is logged. The Meet 18+ block and the no-adult-to-minor-DM rule stay as they are.
create table if not exists horsegpt_lockbox.guardian_views (
  id bigint generated always as identity primary key,
  guardian_link uuid not null,
  minor_link uuid not null,
  what text not null,
  ref uuid,
  viewed_at timestamptz not null default now());
alter table horsegpt_lockbox.guardian_views enable row level security;
revoke all on horsegpt_lockbox.guardian_views from public, anon, authenticated;

create or replace function horsegpt.guardian_teen_link(p_teen uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select l.link_id from horsegpt_lockbox.links l
  join horsegpt_lockbox.guardian_links g on g.minor_link = l.link_id
  join horsegpt.accounts a on a.user_id = l.user_id
  where l.user_id = p_teen and g.guardian_link = horsegpt_lockbox.my_link()
    and g.approved_at is not null and g.ended_at is null
    and (a.age_group = '13_17' or a.is_18_plus is false)
  limit 1;
$$;
revoke all on function horsegpt.guardian_teen_link(uuid) from public, anon, authenticated;

create or replace function horsegpt.guardian_my_teens()
returns table (user_id uuid, member_no bigint, display_name text, joined_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select a.user_id, a.member_no, a.first_name || ' ' || a.last_name, a.created_at
  from horsegpt_lockbox.guardian_links g
  join horsegpt_lockbox.links l on l.link_id = g.minor_link
  join horsegpt.accounts a on a.user_id = l.user_id
  where g.guardian_link = horsegpt_lockbox.my_link() and g.approved_at is not null and g.ended_at is null
    and (a.age_group = '13_17' or a.is_18_plus is false)
  order by a.first_name;
$$;

create or replace function horsegpt.guardian_teen_dm_threads(p_teen uuid)
returns table (thread_id uuid, other_user uuid, other_name text, last_message_at timestamptz, messages bigint)
language plpgsql stable security definer set search_path = '' as $$
declare v_t uuid := horsegpt.guardian_teen_link(p_teen);
begin
  if v_t is null then raise exception 'HG_NOT_PARENT: only a linked parent can see this' using errcode = '42501'; end if;
  return query
    select t.id, horsegpt.user_of_link(o.link_id),
           (select a.first_name || ' ' || a.last_name from horsegpt.accounts a where a.user_id = horsegpt.user_of_link(o.link_id)),
           t.last_message_at, (select count(*) from horsegpt_lockbox.dm_messages d where d.thread_id = t.id)
    from horsegpt_lockbox.dm_members m
    join horsegpt_lockbox.dm_threads t on t.id = m.thread_id
    left join lateral (select x.link_id from horsegpt_lockbox.dm_members x
                       where x.thread_id = t.id and x.link_id <> v_t limit 1) o on true
    where m.link_id = v_t
    order by t.last_message_at desc nulls last;
end $$;

create or replace function horsegpt.guardian_teen_dm_messages(p_teen uuid, p_thread uuid,
  p_before timestamptz default null, p_limit int default 100)
returns table (id uuid, from_teen boolean, body text, attachments jsonb, created_at timestamptz, hidden boolean)
language plpgsql security definer set search_path = '' as $$
declare v_t uuid := horsegpt.guardian_teen_link(p_teen);
begin
  if v_t is null or not exists (select 1 from horsegpt_lockbox.dm_members m where m.thread_id = p_thread and m.link_id = v_t) then
    raise exception 'HG_NOT_PARENT: only a linked parent can see this' using errcode = '42501';
  end if;
  insert into horsegpt_lockbox.guardian_views (guardian_link, minor_link, what, ref)
  values (horsegpt_lockbox.my_link(), v_t, 'dm_thread', p_thread);
  return query
    select d.id, d.sender_link = v_t, d.body, d.attachments, d.created_at, d.hidden_at is not null
    from horsegpt_lockbox.dm_messages d
    where d.thread_id = p_thread and d.created_at < coalesce(p_before, 'infinity'::timestamptz)
    order by d.created_at desc
    limit greatest(1, least(coalesce(p_limit, 100), 500));
end $$;

create or replace function horsegpt.guardian_teen_activity(p_teen uuid, p_limit int default 100)
returns table (kind text, at timestamptz, ref uuid, detail text)
language plpgsql security definer set search_path = '' as $$
declare v_t uuid := horsegpt.guardian_teen_link(p_teen); v_n int := greatest(1, least(coalesce(p_limit, 100), 500));
begin
  if v_t is null then raise exception 'HG_NOT_PARENT: only a linked parent can see this' using errcode = '42501'; end if;
  insert into horsegpt_lockbox.guardian_views (guardian_link, minor_link, what) values (horsegpt_lockbox.my_link(), v_t, 'activity');
  return query
    select * from (
      select 'follows'::text, f.created_at, f.target_id,
             f.target_kind || ': ' || coalesce((select a.first_name || ' ' || a.last_name from horsegpt.accounts a
                                                where f.target_kind = 'member' and a.user_id = f.target_id),
                                               (select p.name from horsegpt.profiles p where p.id = f.target_id), '')
        from horsegpt.follows f where f.follower = p_teen
      union all
      select 'followed_by', f.created_at, f.follower,
             coalesce((select a.first_name || ' ' || a.last_name from horsegpt.accounts a where a.user_id = f.follower), '')
        from horsegpt.follows f where f.target_kind = 'member' and f.target_id = p_teen
      union all
      select 'post', p.created_at, p.id, left(coalesce(p.body, ''), 500) from horsegpt.posts p where p.author = p_teen
      union all
      select 'group_message', g.created_at, g.group_id, left(coalesce(g.body, ''), 500)
        from horsegpt_lockbox.group_messages g where g.sender_link = v_t
      union all
      select 'direct_message', d.created_at, d.thread_id, left(coalesce(d.body, ''), 500)
        from horsegpt_lockbox.dm_messages d where d.sender_link = v_t
    ) x order by 2 desc limit v_n;
end $$;
do $$ declare f text; begin
  foreach f in array array['horsegpt.guardian_my_teens()', 'horsegpt.guardian_teen_dm_threads(uuid)',
    'horsegpt.guardian_teen_dm_messages(uuid,uuid,timestamptz,integer)', 'horsegpt.guardian_teen_activity(uuid,integer)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop; end $$;

-- 5. Saved questions: the shared answer cache shows emails and phone numbers blanked, and the full question is KEPT
--    (correction DATA-1: we keep every name, phone and email). The original text goes to a private lockbox table that
--    no member can read; only the copy shown to other askers is blanked. Member chats and contact details are untouched.
create table if not exists horsegpt_lockbox.answer_cache_questions (
  cache_id uuid primary key,
  question text not null,
  kept_at timestamptz not null default now());
alter table horsegpt_lockbox.answer_cache_questions enable row level security;
revoke all on horsegpt_lockbox.answer_cache_questions from public, anon, authenticated;
create or replace function horsegpt.scrub_pii(p text) returns text language sql immutable set search_path = '' as $$
  select regexp_replace(regexp_replace(coalesce(p, ''),
    '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[email]', 'g'),
    '(\+?1[ .-]?)?\(?[0-9]{3}\)?[ .-]?[0-9]{3}[ .-]?[0-9]{4}', '[phone]', 'g');
$$;
create or replace function horsegpt.answer_cache_scrub() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.question is distinct from horsegpt.scrub_pii(new.question) then
    insert into horsegpt_lockbox.answer_cache_questions (cache_id, question) values (new.id, new.question)
    on conflict (cache_id) do update set question = excluded.question, kept_at = now();
    new.question := horsegpt.scrub_pii(new.question);
  end if;
  return new;
end $$;
drop trigger if exists answer_cache_scrub on horsegpt.answer_cache;
create trigger answer_cache_scrub before insert or update of question on horsegpt.answer_cache
  for each row execute function horsegpt.answer_cache_scrub();
insert into horsegpt_lockbox.answer_cache_questions (cache_id, question)
  select c.id, c.question from horsegpt.answer_cache c where c.question is distinct from horsegpt.scrub_pii(c.question)
  on conflict (cache_id) do nothing;
update horsegpt.answer_cache set question = horsegpt.scrub_pii(question) where question is distinct from horsegpt.scrub_pii(question);

-- 6. AI training reads from one door (correction MINORS-2: under-18s are NOT opted out).
--    Adults: everything unless they opted out. Teens 13-17: horse and riding rows only, never rows about a person
--    (the 03:38Z teen scrub; system setting ai_training_teens stays on). The door never gives out who, or how old.
--    Under 13: only with the parent's yes, asked at sign-off (guardian_add_child p_ai_training) and changeable later.
create or replace view horsegpt.ai_training_research_log with (security_barrier = true) as
  select r.id, r.kind, r.subject_kind, r.subject_ref, r.created_at
    from horsegpt.research_log r
   where r.user_id is null
      or horsegpt.ai_training_scope(r.user_id) = 'full'
      or (horsegpt.ai_training_scope(r.user_id) = 'horse_only' and r.subject_kind in ('horse', 'event', 'result', 'rule'));
revoke all on horsegpt.ai_training_research_log from public, anon, authenticated;
grant select on horsegpt.ai_training_research_log to service_role;

do $$
declare d text := pg_get_functiondef('horsegpt.guardian_add_child(text,text,date,text)'::regprocedure);
begin
  if position('values (v_link, v_child, ''child_account'', left(btrim(p_consent_version), 40));' in d) = 0 then
    raise exception 'guardian_add_child changed; re-check fix 6';
  end if;
  d := replace(d, 'p_consent_version text)', 'p_consent_version text, p_ai_training boolean DEFAULT false)');
  d := replace(d, 'values (v_link, v_child, ''child_account'', left(btrim(p_consent_version), 40));',
    'values (v_link, v_child, ''child_account'', left(btrim(p_consent_version), 40));
  if coalesce(p_ai_training, false) then
    insert into horsegpt_lockbox.consent_records (link_id, child_id, purpose, version)
    values (v_link, v_child, ''ai_training'', left(btrim(p_consent_version), 40));
  end if;');
  drop function horsegpt.guardian_add_child(text, text, date, text);
  execute d;
end $$;
revoke all on function horsegpt.guardian_add_child(text, text, date, text, boolean) from public, anon;
grant execute on function horsegpt.guardian_add_child(text, text, date, text, boolean) to authenticated;

create or replace function horsegpt.guardian_set_child_ai_training(p_child uuid, p_yes boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_link uuid := horsegpt_lockbox.my_link();
begin
  if not exists (select 1 from horsegpt_lockbox.child_riders c where c.id = p_child and c.guardian_link = v_link and c.moved_at is null) then
    raise exception 'Not your child rider' using errcode = '42501';
  end if;
  if p_yes then
    if not exists (select 1 from horsegpt_lockbox.consent_records r where r.child_id = p_child and r.purpose = 'ai_training' and r.withdrawn_at is null) then
      insert into horsegpt_lockbox.consent_records (link_id, child_id, purpose, version) values (v_link, p_child, 'ai_training', 'parent-settings');
    end if;
  else
    update horsegpt_lockbox.consent_records set withdrawn_at = now()
     where child_id = p_child and purpose = 'ai_training' and withdrawn_at is null;
  end if;
end $$;
revoke all on function horsegpt.guardian_set_child_ai_training(uuid, boolean) from public, anon;
grant execute on function horsegpt.guardian_set_child_ai_training(uuid, boolean) to authenticated;

-- training jobs ask this before using anything about an under-13 child rider profile
create or replace function horsegpt.ai_training_child_ok(p_profile uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt_lockbox.child_riders c
                 join horsegpt_lockbox.consent_records r on r.child_id = c.id and r.purpose = 'ai_training' and r.withdrawn_at is null
                 where c.profile_id = p_profile and c.moved_at is null);
$$;
revoke all on function horsegpt.ai_training_child_ok(uuid) from public, anon, authenticated;
grant execute on function horsegpt.ai_training_child_ok(uuid) to service_role;

-- 7. Money records always point at a real invoice or refund.
--    Before: sale_events.invoice_id and refund_id had no link, so a sale could point at nothing.
alter table horsegpt.sale_events drop constraint if exists sale_events_invoice_id_fkey;
alter table horsegpt.sale_events add constraint sale_events_invoice_id_fkey
  foreign key (invoice_id) references horsegpt.invoices (id) on delete set null not valid;
alter table horsegpt.sale_events drop constraint if exists sale_events_refund_id_fkey;
alter table horsegpt.sale_events add constraint sale_events_refund_id_fkey
  foreign key (refund_id) references horsegpt.refunds (id) on delete set null not valid;

-- 8. Missing links get real foreign keys (a deleted barn, upload or fact no longer leaves dangling ids).
alter table horsegpt.uploads drop constraint if exists uploads_barn_id_fkey;
alter table horsegpt.uploads add constraint uploads_barn_id_fkey
  foreign key (barn_id) references horsegpt.profiles (id) on delete set null not valid;
alter table horsegpt.profiles drop constraint if exists profiles_made_from_upload_id_fkey;
alter table horsegpt.profiles add constraint profiles_made_from_upload_id_fkey
  foreign key (made_from_upload_id) references horsegpt.uploads (id) on delete set null not valid;

-- 9. Wiki (from the wiki thread's audit): the under-18 and hide-me rules are checked in one fast pass
--    (45 s -> about 1 s at 200,000 facts), and same-name subjects in different letter case are one subject.
create or replace function horsegpt.known_facts_visible_ids(p_ids uuid[] default null)
returns table (id uuid) language sql stable security definer set search_path = '' as $$
  with me as materialized (select horsegpt.is_admin() a, horsegpt.is_member() m)
  select k.id from me, horsegpt.known_facts k
   where k.status <> 'retired' and (p_ids is null or k.id = any (p_ids))
     and (me.a or (
       me.m
       and not exists (select 1 from horsegpt.profiles p where p.id = k.rider_profile_id and p.is_minor)
       and not exists (select 1 from horsegpt.suppressions s where
             (s.target_kind = 'rider_profile' and lower(s.value) = lower(k.rider_profile_id::text))
          or (s.target_kind = 'animal' and lower(s.value) = lower(k.animal_id::text))
          or (s.target_kind = 'event' and lower(s.value) = lower(k.event_id::text))
          or (k.subject_kind = 'person' and s.target_kind in ('rider_name', 'rider_profile') and lower(s.value) = lower(k.subject_ref))
          or (k.subject_kind = 'horse' and s.target_kind in ('registry_horse', 'horse_name', 'animal') and lower(s.value) = lower(k.subject_ref))
          or (k.subject_kind = 'event' and s.target_kind = 'event' and lower(s.value) = lower(k.subject_ref))
          or (k.subject_kind = 'result' and s.target_kind = 'result' and lower(s.value) = lower(k.subject_ref)))));
$$;
revoke all on function horsegpt.known_facts_visible_ids(uuid[]) from public, anon;
grant execute on function horsegpt.known_facts_visible_ids(uuid[]) to authenticated;
create index if not exists suppressions_kind_lower_idx on horsegpt.suppressions (target_kind, lower(value));
create index if not exists known_facts_kind_lower_ref_idx on horsegpt.known_facts (subject_kind, lower(subject_ref)) where status <> 'retired';

-- 10. Speed: the member results list checks each row with one call instead of ten lookups.
--     Before: every visible result ran result_public_ok with ten arguments per row.
create index if not exists results_status_class_idx on horsegpt.results (status, class_id);

-- 11. (Wave 5 thread) Following feed was 2.3 s with 30,000 posts / 200,000 follows; 25 ms after this. Same rows returned.
--    Tells Postgres the visibility check is expensive, so it filters to people you follow first.
alter function horsegpt.post_visible(uuid, text, uuid, timestamptz) cost 10000;

-- 12. (Wave 5 thread) Member search was 1.0 s for a common name ("pro", 1,000 matches); 87 ms after this. Same rows, same privacy rules.
--    Matches names first, applies block/young-rider rules, cuts to the page size, and only then builds the member cards.
create or replace function horsegpt.member_search(p_q text, p_limit int default 20)
returns table (user_id uuid, member_no bigint, display_name text, roles text[], city text, residence_state text, photo_path text)
language plpgsql stable security definer set search_path = '' as $$
declare v_q text := lower(btrim(coalesce(p_q, ''))); v_me uuid := (select auth.uid());
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if char_length(v_q) < 2 then return; end if;
  return query
    with hits as materialized (
      select a.user_id, a.first_name, a.last_name, a.adult_on from horsegpt.accounts a
      where a.status = 'active' and a.user_id <> v_me
        and (position(v_q in lower(a.first_name || ' ' || a.last_name)) > 0
             or position(v_q in lower(coalesce(a.competes_as, ''))) > 0
             or a.member_no::text = v_q))
    , ok as (
      select h.user_id, h.first_name, h.last_name from hits h
      where not horsegpt.blocked_either(h.user_id)
        and (h.adult_on is null or h.adult_on <= current_date or horsegpt.is_connected(v_me, h.user_id))
      order by h.first_name, h.last_name
      limit greatest(1, least(coalesce(p_limit, 20), 50)))
    select c.* from ok, lateral horsegpt.member_card(ok.user_id) c
    order by ok.first_name, ok.last_name;
end $$;
revoke all on function horsegpt.member_search(text, int) from public, anon;
grant execute on function horsegpt.member_search(text, int) to authenticated;

-- 13. Deleted inviter: their share rolls up to the people above them, and they have a window to come back
--     (Kinnon, Dec 16 07:25Z, correction AFF-1). Deleting an account now first CLOSES it for the reactivate window
--     (system setting inviter_reactivate_days, 90 to start). While closed, every commission that would have gone to
--     them goes to the next active person above them, and their invitees stay theirs. If they reactivate in time they
--     get their spot back. After the window the account is removed for good, and the chain still rolls up through
--     the record kept in horsegpt.inviter_rollups.
insert into horsegpt.system_settings (key, value, is_public, owner_only, description)
values ('inviter_reactivate_days', '90'::jsonb, false, true,
        'Days a deleted (closed) member can reactivate and get their invite spot back. Their share rolls up meanwhile.')
on conflict (key) do nothing;

alter table horsegpt.accounts drop constraint if exists accounts_status_check;
alter table horsegpt.accounts add constraint accounts_status_check check (status in ('active', 'frozen', 'banned', 'closed'));
alter table horsegpt.accounts add column if not exists closed_at timestamptz;
alter table horsegpt.accounts add column if not exists reactivate_until timestamptz;

create table if not exists horsegpt.inviter_rollups (
  user_id uuid primary key,
  invited_by uuid,
  member_no bigint,
  closed_at timestamptz,
  deleted_at timestamptz not null default now());
alter table horsegpt.inviter_rollups enable row level security;
revoke all on horsegpt.inviter_rollups from public, anon, authenticated;
grant select on horsegpt.inviter_rollups to service_role;

create or replace function horsegpt.keep_inviter_rollup() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into horsegpt.inviter_rollups (user_id, invited_by, member_no, closed_at)
  values (old.user_id, coalesce(old.invited_by, old.invited_by_deleted), old.member_no, old.closed_at)
  on conflict (user_id) do update set invited_by = excluded.invited_by, deleted_at = now();
  return old;
end $$;
drop trigger if exists accounts_keep_inviter_rollup on horsegpt.accounts;
create trigger accounts_keep_inviter_rollup before delete on horsegpt.accounts
  for each row execute function horsegpt.keep_inviter_rollup();

-- The people who get paid on a member's purchase, nearest first, skipping closed or removed accounts.
create or replace function horsegpt.paying_upline(p_user uuid, p_tiers int default 4)
returns table (tier int, user_id uuid)
language plpgsql stable security definer set search_path = '' as $$
declare v_cur uuid := p_user; v_next uuid; v_seen uuid[] := array[p_user]; v_tier int := 0; v_steps int := 0; v_status text;
begin
  while v_tier < greatest(1, least(coalesce(p_tiers, 4), 10)) and v_cur is not null and v_steps < 10000 loop
    v_steps := v_steps + 1;
    select coalesce(a.invited_by, a.invited_by_deleted) into v_next from horsegpt.accounts a where a.user_id = v_cur;
    if not found then select r.invited_by into v_next from horsegpt.inviter_rollups r where r.user_id = v_cur; end if;
    exit when v_next is null or v_next = any (v_seen);
    v_seen := v_seen || v_next;
    v_cur := v_next;
    select a.status into v_status from horsegpt.accounts a where a.user_id = v_next;
    if found and v_status <> 'closed' then
      v_tier := v_tier + 1;
      tier := v_tier; user_id := v_next; return next;
    end if;
  end loop;
end $$;
revoke all on function horsegpt.paying_upline(uuid, int) from public, anon, authenticated;
grant execute on function horsegpt.paying_upline(uuid, int) to service_role;

-- Learn sales pay the rolled-up people
do $$
declare d text := pg_get_functiondef('horsegpt.learn_affiliate_split()'::regprocedure);
  old_loop text := '    v_cur := new.buyer_id; v_seen := array[new.buyer_id];
    while v_tier < 4 and v_cur is not null loop
      select a.invited_by into v_cur from horsegpt.accounts a where a.user_id = v_cur;
      exit when v_cur is null or v_cur = any (v_seen);
      v_seen := v_seen || v_cur;
      v_tier := v_tier + 1;';
  new_loop text := '    for r in select u.tier, u.user_id from horsegpt.paying_upline(new.buyer_id, 4) u order by u.tier loop
      v_tier := r.tier; v_cur := r.user_id;';
begin
  if position(old_loop in d) = 0 then raise exception 'learn_affiliate_split changed; re-check fix 13'; end if;
  execute replace(d, old_loop, new_loop);
end $$;

-- Plan sales tell Yalls Affiliates exactly who is paid after the roll-up ("paid_upline", nearest first)
do $$
declare d text := pg_get_functiondef('horsegpt.emit_sale_event()'::regprocedure);
begin
  if position('''stripe_id'', new.stripe_ref, ''test_mode'', v_test)' in d) = 0 then raise exception 'emit_sale_event changed; re-check fix 13'; end if;
  execute replace(d, '''stripe_id'', new.stripe_ref, ''test_mode'', v_test)',
    '''stripe_id'', new.stripe_ref, ''test_mode'', v_test,
      ''paid_upline'', (select coalesce(jsonb_agg(jsonb_build_object(''tier'', u.tier, ''yalls_id'', u.user_id) order by u.tier), ''[]''::jsonb)
                       from horsegpt.paying_upline(new.account_id, 4) u))');
end $$;

-- Close (the "delete my account" step), reactivate, and the job that removes accounts after the window
create or replace function horsegpt.close_account(p_user uuid default null, p_reason text default null)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare v_user uuid := coalesce(p_user, (select auth.uid())); v_days int; v_until timestamptz;
begin
  if v_user is null or (v_user <> (select auth.uid()) and not horsegpt.is_admin() and (select auth.role()) <> 'service_role') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  v_days := greatest(0, coalesce((select (s.value #>> '{}')::int from horsegpt.system_settings s where s.key = 'inviter_reactivate_days'), 90));
  v_until := now() + make_interval(days => v_days);
  perform set_config('horsegpt.allow_status_change', 'on', true);
  update horsegpt.accounts set status = 'closed', closed_at = now(), reactivate_until = v_until
   where user_id = v_user and status <> 'closed';
  if not found then raise exception 'HG_NOT_FOUND: no open account' using errcode = 'P0002'; end if;
  perform set_config('horsegpt.allow_status_change', 'off', true);
  insert into horsegpt_lockbox.billing_jobs (kind, stripe_subscription_id, reason, requested_by)
  select 'cancel_now', s.stripe_subscription_id, 'account_closed', (select auth.uid())
  from horsegpt.subscriptions s
  where s.account_id = v_user and s.status in ('active', 'trialing', 'past_due', 'incomplete', 'unpaid', 'paused')
  on conflict do nothing;
  return v_until;
end $$;
revoke all on function horsegpt.close_account(uuid, text) from public, anon;
grant execute on function horsegpt.close_account(uuid, text) to authenticated, service_role;

create or replace function horsegpt.reactivate_my_account() returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('horsegpt.allow_status_change', 'on', true);
  update horsegpt.accounts set status = 'active', closed_at = null, reactivate_until = null
   where user_id = (select auth.uid()) and status = 'closed' and reactivate_until > now();
  if not found then raise exception 'HG_CANNOT_REACTIVATE: the reactivate window has ended or the account is not closed' using errcode = '42501'; end if;
  perform set_config('horsegpt.allow_status_change', 'off', true);
  return true;
end $$;
revoke all on function horsegpt.reactivate_my_account() from public, anon;
grant execute on function horsegpt.reactivate_my_account() to authenticated;

create or replace function horsegpt.service_purge_closed_accounts(p_limit int default 500) returns int
language plpgsql security definer set search_path = '' as $$
declare v_n int;
begin
  with gone as (
    select a.user_id from horsegpt.accounts a
    where a.status = 'closed' and a.reactivate_until <= now()
    order by a.reactivate_until limit greatest(1, least(coalesce(p_limit, 500), 5000)))
  delete from auth.users u using gone where u.id = gone.user_id;
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke all on function horsegpt.service_purge_closed_accounts(int) from public, anon, authenticated;
grant execute on function horsegpt.service_purge_closed_accounts(int) to service_role;

-- 14. Speed: horse lists and horse links work out "which horses can I see" once per page, not once per horse.
--     Before: two checks ran per horse row (1.1-1.5 s at 10,000 members; animal links 2.9 s). Same rows returned.
create or replace function horsegpt.my_care_animal_ids() returns uuid[]
language sql stable security definer set search_path = '' as $$
  with me as (select (select auth.uid()) uid)
  select coalesce(array_agg(distinct x.animal_id), '{}') from me, lateral (
    select s.animal_id from horsegpt.horse_shares s
     where s.user_id = me.uid and s.revoked_at is null and (s.expires_at is null or s.expires_at > now())
    union all
    select h.animal_id from (
        select bh.animal_id, bh.barn_id, bh.client_user_id, bh.billpayer_user_id
          from horsegpt.barn_horses bh where bh.ended_on is null
        union all
        select an.id, an.farm_id, null::uuid, null::uuid from horsegpt.animals an where an.farm_id is not null) h
      join horsegpt.profiles p on p.id = h.barn_id
     where (p.owner_id = me.uid and p.kind in ('farm', 'business'))
        or exists (select 1 from horsegpt.barn_members m
                    where m.barn_id = h.barn_id and m.user_id = me.uid and m.accepted_at is not null and m.removed_at is null
                      and not exists (select 1 from horsegpt.blocks b where b.blocker = p.owner_id and b.blocked = me.uid)
                      and (m.acts_for_owner or (case when m.role = 'client' then me.uid in (h.client_user_id, h.billpayer_user_id)
                                                     else m.all_horses or h.animal_id = any (m.horse_ids) end)))) x
  where me.uid is not null and horsegpt._active(me.uid)
    and not exists (select 1 from horsegpt.animals an join horsegpt.blocks b on b.blocker = an.owner_id and b.blocked = me.uid
                    where an.id = x.animal_id);
$$;
create or replace function horsegpt.my_tied_animal_ids(p_min_level int default 1) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct t.animal_id), '{}')
  from horsegpt.animal_ties t
  left join horsegpt.profiles p on p.id = t.party_profile_id
  where t.status = 'active' and (t.end_date is null or t.end_date >= current_date)
    and (t.party_user_id = (select auth.uid()) or p.owner_id = (select auth.uid()))
    and (case t.permission when 'manage' then 3 when 'edit' then 2 else 1 end) >= coalesce(p_min_level, 1)
    and horsegpt.is_member();
$$;
create or replace function horsegpt.my_blocked_ids() returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(b.blocked), '{}') from horsegpt.blocks b where b.blocker = (select auth.uid());
$$;
create or replace function horsegpt.my_profile_ids() returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(p.id), '{}') from horsegpt.profiles p where p.owner_id = (select auth.uid());
$$;
do $$ declare f text; begin
  foreach f in array array['horsegpt.my_care_animal_ids()', 'horsegpt.my_tied_animal_ids(integer)', 'horsegpt.my_blocked_ids()', 'horsegpt.my_profile_ids()'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop; end $$;

alter policy animals_select on horsegpt.animals using (
  (owner_id = (select auth.uid()))
  or ((select horsegpt.is_member()) and (
        (visibility = 'members' and ((hidden_at is null and not (owner_id = any ((select horsegpt.my_blocked_ids())::uuid[]))) or (select horsegpt.is_admin())))
     or (visibility in ('members', 'team') and hidden_at is null and id = any ((select horsegpt.my_tied_animal_ids(1))::uuid[])))));
alter policy animals_select_care on horsegpt.animals using (id = any ((select horsegpt.my_care_animal_ids())::uuid[]));
alter policy animal_ties_select on horsegpt.animal_ties using (
  (party_user_id = (select auth.uid())) or (created_by = (select auth.uid()))
  or (party_profile_id is not null and party_profile_id = any ((select horsegpt.my_profile_ids())::uuid[]))
  or animal_id in (select a.id from horsegpt.animals a where a.owner_id = (select auth.uid()))
  or animal_id = any ((select horsegpt.my_tied_animal_ids(3))::uuid[])
  or (visibility = 'members' and status in ('active', 'ended') and animal_id in (select a.id from horsegpt.animals a)));

commit;

-- =====================================================================================================
-- Part 2: yalls-backend (wrzrymnfrtfskgvzbkwh). Same fix list, other database. Run there only, after its backup.
-- =====================================================================================================
-- B1. Nobody outside the app server can try directory keys: the key check is no longer callable by the public.
--   revoke execute on function horsegpt_read.ok(text) from public, anon, authenticated;
-- B2. Lock the four directory backup copies now (RLS on), delete them after sign-off.
--   alter table horsegpt_read.businesses_bak_20261216c enable row level security;  (same for _d, _e, _g)
-- B3. Standings totals (about $1.5B, mostly USTA harness) stop showing as race results:
--   in horsegpt_results_for / horsegpt_event_results / horsegpt_results_find / horsegpt_event_get add
--   "and coalesce(r.row_type,'') not in ('standings','aggregate')".
-- B4. The WPRA double count (about $48M) stops showing: read barrel money from barrel_db.results_money, not barrel_db.results.
-- B5. Missing join indexes: equine_db.event_classes(event_id), equine_db.results(event_class_id) (create concurrently).
-- B6. Pin search_path on the 7 equine_db helper functions.
-- Full SQL for Part 2: web/supabase/registry/20261217_db_audit_fixes_yalls_backend.sql
