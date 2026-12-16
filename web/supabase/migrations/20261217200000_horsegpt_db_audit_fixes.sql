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

-- 4. Teen and child riders' profiles and @handles are hidden from adult strangers.
--    Before: any member could open a minor's profile and handle (visibility "members" is the default).
--    Now only the minor, their parent or helpers, people they are connected with and their own team can see them.
create or replace function horsegpt.minor_visible_to_me(p_owner uuid, p_profile_minor boolean default false)
returns boolean language sql stable security definer set search_path = '' as $$
  select
    (select auth.uid()) = p_owner
    or horsegpt.is_admin()
    or horsegpt.can_act_for(p_owner)
    or (not coalesce(p_profile_minor, false)
        and not exists (select 1 from horsegpt.accounts a where a.user_id = p_owner
                          and (a.age_group = '13_17' or a.is_18_plus is false)))
    or horsegpt.is_connected((select auth.uid()), p_owner);
$$;
revoke all on function horsegpt.minor_visible_to_me(uuid, boolean) from public, anon;
grant execute on function horsegpt.minor_visible_to_me(uuid, boolean) to authenticated;

alter policy profiles_select on horsegpt.profiles using (
  ((owner_id = (select auth.uid())) or horsegpt.can_act_for(owner_id)
   or (horsegpt.is_member() and ((horsegpt.is_admin() and (visibility <> 'private'))
       or ((hidden_at is null) and (not horsegpt.blocked_by_me(owner_id)) and horsegpt.account_active(owner_id)
           and ((visibility = 'members') or ((visibility = 'team') and horsegpt.is_team_member(id)))))))
  and (horsegpt.minor_visible_to_me(owner_id, is_minor) or ((visibility = 'team') and horsegpt.is_team_member(id))));

alter policy handles_select on horsegpt.handles using (
  ((owner_id = (select auth.uid()))
   or (horsegpt.is_member() and horsegpt.account_active(owner_id) and (not horsegpt.blocked_by_me(owner_id))))
  and horsegpt.minor_visible_to_me(owner_id, false));

-- 4b. Who a teen follows (and who follows them) is hidden from adult strangers, like their profile.
alter policy follows_select on horsegpt.follows using (
  (follower = (select auth.uid()))
  or ((not is_private) and horsegpt.is_member() and horsegpt.account_active(follower) and (not horsegpt.blocked_by_me(follower))
      and horsegpt.minor_visible_to_me(follower, false)
      and (target_kind <> 'member' or horsegpt.minor_visible_to_me(target_id, false))));

-- 5. Member questions saved for re-use have emails and phone numbers blanked out.
--    Before: answer_cache kept the raw question, so a typed email or phone could be shown to the next asker or used in training.
create or replace function horsegpt.scrub_pii(p text) returns text language sql immutable set search_path = '' as $$
  select regexp_replace(regexp_replace(coalesce(p, ''),
    '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[email]', 'g'),
    '(\+?1[ .-]?)?\(?[0-9]{3}\)?[ .-]?[0-9]{3}[ .-]?[0-9]{4}', '[phone]', 'g');
$$;
create or replace function horsegpt.answer_cache_scrub() returns trigger language plpgsql set search_path = '' as $$
begin new.question := horsegpt.scrub_pii(new.question); return new; end $$;
drop trigger if exists answer_cache_scrub on horsegpt.answer_cache;
create trigger answer_cache_scrub before insert or update of question on horsegpt.answer_cache
  for each row execute function horsegpt.answer_cache_scrub();
update horsegpt.answer_cache set question = horsegpt.scrub_pii(question) where question ~ '@|[0-9]{3}[ .-]?[0-9]{4}';

-- 6. AI training only ever reads from one door that obeys the opt-out and the age rules.
--    Before: ai_training_scope() existed but nothing called it, so opted-out members and minors were not filtered.
--    Now training jobs must read research_log through this view; opted-out members and under-18s are left out.
create or replace view horsegpt.ai_training_research_log with (security_barrier = true) as
  select r.id, r.kind, r.subject_kind, r.subject_ref, r.created_at
    from horsegpt.research_log r
   where r.user_id is null or horsegpt.ai_training_scope(r.user_id) = 'full';
revoke all on horsegpt.ai_training_research_log from public, anon, authenticated;
grant select on horsegpt.ai_training_research_log to service_role;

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
