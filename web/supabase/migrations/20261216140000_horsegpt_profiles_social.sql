-- HorseGPT: profiles and setup, invites, social and safety (2026-12-16).
-- Target: Supabase project "HorseGPT APP", schemas horsegpt and horsegpt_lockbox only, plus two new PRIVATE
-- storage buckets (post-media, dm-media). Nothing here touches fleet_ops, mail or public.
--
-- PLAIN-ENGLISH SUMMARY (for a non-programmer)
--   Accounts and age
--     * Riders under 18 can now have accounts (the old "must be 18" check is gone). Sign-up asks either "18 or
--       older" or a birth date; the birth date itself is NOT stored, only the day the member turns 18.
--     * Children under 13 do not get their own login: a parent adds them under the parent's account, the
--       parent's consent is recorded, and their rider page shows initials only. When the child is 13 or older the
--       parent can send them an invite and the page and history move to the child's own account; the parent tie
--       stays on file with dates.
--     * Members choose how their name shows, the name they compete under, and who can see each detail on their
--       member card (everyone, connections only, or only me).
--   Setup chat
--     * The chat-style setup questions (from setup-questions.json) are stored as data. Answers, skipped
--       questions, the "Add later" list and progress ("question 4 of about 7", hard cap of 8) are stored per member.
--   Pages
--     * New page kinds: fan, organization, person. Pages can be "team only". Pages made from uploads start
--       "unclaimed"; people and businesses claim them with proof; admins approve and give a Verified badge.
--     * Every page change is kept as history. One @handle space for members, pages and horses.
--     * Team (barn) members with roles, team invites tied to one email, delegated access, member and page
--       directory search (young riders are left out of
--       search for people they are not connected to).
--   Invites
--     * Personal share link, invite note, one-tap resend of an expired invite, an anonymous-safe join-page preview,
--       admin search by member number, the downward invite tree, and invite reminders (only if the sender turns
--       them on).
--     * An append-only events list (invite sent, opened, account made, inviter corrected, sale, refund,
--       chargeback) that only admins and the server can read. The separate commission system (Yalls Cash) reads it.
--       HorseGPT moves no money.
--   Social and safety
--     * Follows (public or private, favourite, pinned, result alerts), mutes, connections ("why we're connected"),
--       suggested day-one follows, posts with comments and reactions, a feed, direct messages (kept in the private
--       lockbox), private notes only you see, notification settings and an in-app notifications list.
--     * Report now covers posts, comments and messages; reports about a minor at risk or animal welfare go to the top
--       of the queue and alert every admin. Blocking also hides posts and stops messages and follows.
--     * Frozen or banned members' pages, posts, comments, follows and messages disappear at once. Admins can hand a
--       page to its rightful owner (logged in page history). Members can download all their own data in one file.
--       Login email changes are logged.
--     * Daily spam limits: 30 posts, 100 comments, 100 messages, 200 follows, 5 claims (picks; reports stay at 10).
--
-- UNDO (run as the database owner; removes everything this file adds and puts back what it replaced)
--   select cron.unschedule('horsegpt-daily-reminders') where exists (select 1 from pg_extension where extname = 'pg_cron');
--   drop policy if exists horsegpt_post_media_insert on storage.objects;
--   drop policy if exists horsegpt_post_media_select on storage.objects;
--   drop policy if exists horsegpt_post_media_delete on storage.objects;
--   drop policy if exists horsegpt_dm_media_insert on storage.objects;
--   drop policy if exists horsegpt_dm_media_select on storage.objects;
--   drop policy if exists horsegpt_dm_media_delete on storage.objects;
--   delete from storage.buckets where id in ('post-media', 'dm-media');
--   drop trigger if exists horsegpt_on_auth_user_email on auth.users;
--   drop table if exists horsegpt_lockbox.dm_messages, horsegpt_lockbox.dm_members, horsegpt_lockbox.dm_threads,
--     horsegpt_lockbox.private_notes, horsegpt_lockbox.consent_records, horsegpt_lockbox.guardian_links,
--     horsegpt_lockbox.child_riders, horsegpt_lockbox.email_changes cascade;
--   drop table if exists horsegpt.notifications, horsegpt.notification_prefs, horsegpt.post_reactions,
--     horsegpt.post_comments, horsegpt.post_tags, horsegpt.posts, horsegpt.mutes, horsegpt.follows,
--     horsegpt.outbound_events, horsegpt.invite_share_links, horsegpt.contact_optouts, horsegpt.delegates,
--     horsegpt.org_members, horsegpt.handles, horsegpt.page_claims, horsegpt.page_revisions, horsegpt.field_privacy,
--     horsegpt.setup_progress, horsegpt.add_later, horsegpt.setup_answers, horsegpt.setup_lists,
--     horsegpt.setup_questions cascade;
--   drop trigger if exists profiles_guard_owner on horsegpt.profiles;
--   drop trigger if exists profiles_revision on horsegpt.profiles;
--   drop trigger if exists accounts_emit_made on horsegpt.accounts;
--   drop trigger if exists accounts_guard_age on horsegpt.accounts;
--   drop trigger if exists follows_on_insert on horsegpt.follows;
--   drop trigger if exists invite_links_emit on horsegpt.invite_links;
--   drop trigger if exists inviter_corrections_emit on horsegpt.inviter_corrections;
--   -- then drop every function this file CREATES (listed in the grants section at the end, array v_mine) with
--   --   do $$ declare r record; begin for r in select p.oid::regprocedure f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--   --     where n.nspname in ('horsegpt','horsegpt_lockbox') and p.proname = any(<v_mine>) loop execute 'drop function ' || r.f || ' cascade'; end loop; end $$;
--   -- and re-run from 20261216010000_horsegpt_day_one_tracks.sql the bodies of report_item, admin_reports,
--   -- admin_resolve_report, the reports_target_kind_check constraint and the profiles_select policy; from
--   -- 20261215230000 member_card, invite_list;
--   -- from 20261215220000 handle_new_user and the policies profiles_update / profiles_delete.
--   alter table horsegpt.invite_links drop constraint invite_links_channel_check;
--   alter table horsegpt.invite_links add constraint invite_links_channel_check check (channel in ('copy','text','email','qr','other'));
--   alter table horsegpt.invite_links drop column team_profile_id, drop column team_role, drop column expiry_reminded_at,
--     drop column unopened_reminded_at;
--   alter table horsegpt_lockbox.invite_contacts drop column note;
--   alter table horsegpt.profiles drop constraint profiles_visibility_check;
--   alter table horsegpt.profiles add constraint profiles_visibility_check check (visibility in ('members','private'));
--   alter table horsegpt.profiles drop column claim_status, drop column verified_at, drop column verified_by,
--     drop column made_from_upload_id, drop column disambiguation, drop column related_links;
--   alter table horsegpt.accounts drop column adult_on, drop column competes_as, drop column name_display;
--   alter table horsegpt.accounts add constraint accounts_is_18_plus_check check (is_18_plus);  -- only if every row is 18+
--   -- Enum values fan / organization / person added to horsegpt.profile_kind cannot be removed in place;
--   -- delete rows using them, then recreate the type if they must go.

-- ===========================================================================
-- 1. ACCOUNTS: age, names, privacy per field
-- ===========================================================================

-- PRO-22: under-18 members are allowed. The column stays (true = signed up as 18+), the must-be-true check goes.
alter table horsegpt.accounts drop constraint if exists accounts_is_18_plus_check;

alter table horsegpt.accounts
  -- the day the member turns 18 (null = 18 or older at sign-up). The birth date itself is never stored.
  add column adult_on date,
  add column competes_as text check (competes_as is null or char_length(btrim(competes_as)) between 1 and 80),
  add column name_display text not null default 'first_last_initial'
    check (name_display in ('first_last_initial', 'full', 'first_only'));
create index accounts_adult_on_idx on horsegpt.accounts (adult_on) where adult_on is not null;
create index accounts_status_idx on horsegpt.accounts (status);
grant update (competes_as, name_display) on horsegpt.accounts to authenticated;

-- Is this account active (not frozen or banned)? Used by read rules to hide frozen/banned members at once.
create or replace function horsegpt.account_active(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.accounts a where a.user_id = p_user and a.status = 'active');
$$;

-- Is this member under 18 today?
create or replace function horsegpt.is_minor_account(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.accounts a where a.user_id = p_user and a.adult_on > current_date);
$$;

-- Name as the member chose to show it.
create or replace function horsegpt.display_name(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case a.name_display
           when 'full' then a.first_name || ' ' || a.last_name
           when 'first_only' then a.first_name
           else a.first_name || ' ' || left(a.last_name, 1) || '.' end
  from horsegpt.accounts a where a.user_id = p_user and horsegpt.is_member();
$$;

-- Did this owner block the signed-in member? (the reverse of blocked_by_me)
create or replace function horsegpt.has_blocked_me(p_owner uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.blocks b where b.blocker = p_owner and b.blocked = (select auth.uid()));
$$;

-- Block either way between the signed-in member and p_other.
create or replace function horsegpt.blocked_either(p_other uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.blocks b
                 where (b.blocker = (select auth.uid()) and b.blocked = p_other)
                    or (b.blocker = p_other and b.blocked = (select auth.uid())));
$$;

-- The age field is locked (a separate trigger, so it stays locked whichever migration last replaces
-- guard_account_fields). Members also have no column grant on adult_on.
create or replace function horsegpt.guard_account_age()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.adult_on is distinct from old.adult_on then
    raise exception 'That field cannot be changed' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger accounts_guard_age before update on horsegpt.accounts
  for each row execute function horsegpt.guard_account_age();

-- Privacy per field on the member card. No row = 'members' (every signed-in member).
create table horsegpt.field_privacy (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  field text not null check (field in ('city', 'residence_state', 'roles', 'photo', 'competes_as')),
  audience text not null check (audience in ('members', 'connections', 'only_me')),
  updated_at timestamptz not null default now(),
  primary key (user_id, field)
);
alter table horsegpt.field_privacy enable row level security;
alter table horsegpt.field_privacy force row level security;
create policy field_privacy_own_select on horsegpt.field_privacy for select to authenticated
  using (user_id = (select auth.uid()));
create policy field_privacy_own_insert on horsegpt.field_privacy for insert to authenticated
  with check (user_id = (select auth.uid()) and horsegpt.is_member());
create policy field_privacy_own_update on horsegpt.field_privacy for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy field_privacy_own_delete on horsegpt.field_privacy for delete to authenticated
  using (user_id = (select auth.uid()));
create trigger field_privacy_touch before update on horsegpt.field_privacy
  for each row execute function horsegpt.touch_updated_at();

-- ===========================================================================
-- 2. PAGES: kinds, claims, team visibility, teams, delegates
-- ===========================================================================
-- New page kinds. (Compared as text everywhere in this file, so the new values are never used in the same
-- transaction that adds them.)
alter type horsegpt.profile_kind add value if not exists 'fan';
alter type horsegpt.profile_kind add value if not exists 'organization';
alter type horsegpt.profile_kind add value if not exists 'person';

alter table horsegpt.profiles
  add column claim_status text not null default 'claimed'
    check (claim_status in ('unclaimed', 'pending', 'claimed', 'verified')),
  add column verified_at timestamptz,
  add column verified_by uuid references auth.users (id) on delete set null,
  -- loose link to the uploads area's upload row (wired later)
  add column made_from_upload_id uuid,
  add column disambiguation text check (disambiguation is null or char_length(disambiguation) <= 120),
  add column related_links jsonb not null default '[]'::jsonb
    check (jsonb_typeof(related_links) = 'array' and jsonb_array_length(related_links) <= 20);
create index profiles_claim_status_idx on horsegpt.profiles (claim_status) where claim_status <> 'claimed';
create index profiles_verified_by_idx on horsegpt.profiles (verified_by);
create index profiles_upload_idx on horsegpt.profiles (made_from_upload_id);
create index profiles_name_trgm_idx on horsegpt.profiles (lower(name) text_pattern_ops);

-- PRO-48: public on HorseGPT ('members' = every signed-in member), team only, or private.
alter table horsegpt.profiles drop constraint if exists profiles_visibility_check;
alter table horsegpt.profiles add constraint profiles_visibility_check
  check (visibility in ('members', 'team', 'private'));

-- Team (barn) members of a page, with a role. The page owner is always the owner and is not listed here.
create table horsegpt.org_members (
  profile_id uuid not null references horsegpt.profiles (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('admin', 'staff', 'client', 'vet', 'viewer')),
  status text not null default 'invited' check (status in ('invited', 'active')),
  added_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (profile_id, user_id)
);
create index org_members_user_idx on horsegpt.org_members (user_id);
create index org_members_added_by_idx on horsegpt.org_members (added_by);
alter table horsegpt.org_members enable row level security;
alter table horsegpt.org_members force row level security;

-- Delegated access (PRO-46): the owner lets another member run their pages.
create table horsegpt.delegates (
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  delegate_id uuid not null references auth.users (id) on delete cascade,
  scope text not null default 'pages' check (scope in ('pages')),
  granted_at timestamptz not null default now(),
  primary key (owner_id, delegate_id),
  constraint delegates_not_self check (owner_id <> delegate_id)
);
create index delegates_delegate_idx on horsegpt.delegates (delegate_id);
alter table horsegpt.delegates enable row level security;
alter table horsegpt.delegates force row level security;

-- Follows (SOC-01/02/05/11, PRO-36/41): a member, a page or a horse.
create table horsegpt.follows (
  id uuid primary key default gen_random_uuid(),
  follower uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- 'event' = a row in the events area's horsegpt.events (loose link, wired later)
  target_kind text not null check (target_kind in ('member', 'profile', 'animal', 'event')),
  target_id uuid not null,
  is_private boolean not null default false,
  source text not null default 'manual' check (source in ('manual', 'day_one', 'inviter')),
  favorite boolean not null default false,
  pinned boolean not null default false,
  alerts boolean not null default false,
  created_at timestamptz not null default now(),
  unique (follower, target_kind, target_id),
  constraint follows_pin_pages_only check (not pinned or target_kind = 'profile')
);
create index follows_target_idx on horsegpt.follows (target_kind, target_id);
create index follows_follower_created_idx on horsegpt.follows (follower, created_at desc);
alter table horsegpt.follows enable row level security;
alter table horsegpt.follows force row level security;

-- Mutes (SOC-16): stop seeing a member's or a page's posts without blocking.
create table horsegpt.mutes (
  muter uuid not null default auth.uid() references auth.users (id) on delete cascade,
  target_kind text not null check (target_kind in ('member', 'profile')),
  target_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (muter, target_kind, target_id)
);
create index mutes_target_idx on horsegpt.mutes (target_kind, target_id);
alter table horsegpt.mutes enable row level security;
alter table horsegpt.mutes force row level security;

-- ---------------------------------------------------------------------------
-- helpers that read the tables above (security definer, so policies don't recurse)
-- ---------------------------------------------------------------------------
create or replace function horsegpt.is_team_member(p_profile uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.org_members m
                 where m.profile_id = p_profile and m.user_id = (select auth.uid()) and m.status = 'active')
      or exists (select 1 from horsegpt.profiles p where p.id = p_profile and p.owner_id = (select auth.uid()));
$$;

create or replace function horsegpt.is_team_admin(p_profile uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and (
    exists (select 1 from horsegpt.profiles p where p.id = p_profile and p.owner_id = (select auth.uid()))
    or exists (select 1 from horsegpt.org_members m
               where m.profile_id = p_profile and m.user_id = (select auth.uid())
                 and m.status = 'active' and m.role = 'admin'));
$$;

create or replace function horsegpt.can_act_for(p_owner uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and exists (
    select 1 from horsegpt.delegates d
    where d.owner_id = p_owner and d.delegate_id = (select auth.uid()) and horsegpt.account_active(p_owner));
$$;

-- Do two members share an active team (both on the same page, or one owns a page the other is on)?
create or replace function horsegpt.share_team(p_a uuid, p_b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from (select m.profile_id from horsegpt.org_members m where m.user_id = p_a and m.status = 'active'
          union select p.id from horsegpt.profiles p where p.owner_id = p_a) ta
    join (select m.profile_id from horsegpt.org_members m where m.user_id = p_b and m.status = 'active'
          union select p.id from horsegpt.profiles p where p.owner_id = p_b) tb on ta.profile_id = tb.profile_id);
$$;

-- Does p_a follow member p_b?
create or replace function horsegpt.follows_member(p_a uuid, p_b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.follows f
                 where f.follower = p_a and f.target_kind = 'member' and f.target_id = p_b);
$$;

-- "Connected" (pick): follow each other, share a team, or one invited the other.
-- Answers only about the signed-in member (one of the two must be them), so it can't be used to probe others.
create or replace function horsegpt.is_connected(p_a uuid, p_b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) in (p_a, p_b) and (p_a = p_b
      or (horsegpt.follows_member(p_a, p_b) and horsegpt.follows_member(p_b, p_a))
      or horsegpt.share_team(p_a, p_b)
      or exists (select 1 from horsegpt.accounts a
                 where (a.user_id = p_a and a.invited_by = p_b) or (a.user_id = p_b and a.invited_by = p_a)));
$$;

-- Can the signed-in member see this field of p_user's card?
create or replace function horsegpt.field_visible(p_user uuid, p_field text)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_user = (select auth.uid()) or horsegpt.is_admin()
      or coalesce((select case fp.audience
                            when 'members' then true
                            when 'connections' then horsegpt.is_connected((select auth.uid()), p_user)
                            else false end
                   from horsegpt.field_privacy fp where fp.user_id = p_user and fp.field = p_field), true);
$$;

-- Member card (same columns as before) now honours the chosen name display and privacy per field.
create or replace function horsegpt.member_card(p_user uuid)
returns table (user_id uuid, member_no bigint, display_name text, roles text[], city text, residence_state text, photo_path text)
language sql stable security definer set search_path = '' as $$
  select a.user_id, a.member_no, horsegpt.display_name(a.user_id),
         case when horsegpt.field_visible(a.user_id, 'roles') then a.roles else '{}'::text[] end,
         case when horsegpt.field_visible(a.user_id, 'city') then a.city end,
         case when horsegpt.field_visible(a.user_id, 'residence_state') then a.residence_state end,
         case when horsegpt.field_visible(a.user_id, 'photo') then a.photo_path end
  from horsegpt.accounts a
  where a.user_id = p_user and a.status = 'active' and horsegpt.is_member();
$$;

-- Fuller member page header: card + competes-as name, member since, follower counts, under-18 flag.
create or replace function horsegpt.member_profile(p_user uuid)
returns table (user_id uuid, member_no bigint, display_name text, competes_as text, roles text[], city text,
               residence_state text, photo_path text, member_since timestamptz, is_minor boolean,
               followers int, following int, i_follow boolean, connected boolean)
language sql stable security definer set search_path = '' as $$
  select c.user_id, c.member_no, c.display_name,
         case when horsegpt.field_visible(a.user_id, 'competes_as') then a.competes_as end,
         c.roles, c.city, c.residence_state, c.photo_path, a.created_at, a.adult_on > current_date,
         (select count(*)::int from horsegpt.follows f where f.target_kind = 'member' and f.target_id = a.user_id and not f.is_private),
         (select count(*)::int from horsegpt.follows f where f.follower = a.user_id and not f.is_private),
         horsegpt.follows_member((select auth.uid()), a.user_id),
         horsegpt.is_connected((select auth.uid()), a.user_id)
  from horsegpt.member_card(p_user) c join horsegpt.accounts a on a.user_id = c.user_id
  where not horsegpt.blocked_by_me(p_user);
$$;

-- ---------------------------------------------------------------------------
-- profiles: new read / write rules
--   read: owner; delegates; admins (not private); otherwise active, unhidden, not blocked, owner not frozen,
--         and visible to all members ('members') or to the page's team ('team').
--   write: owner or delegate or team admin; never an unclaimed page (made from an upload) except by admins.
-- ---------------------------------------------------------------------------
drop policy if exists profiles_select on horsegpt.profiles;
create policy profiles_select on horsegpt.profiles for select to authenticated
  using (
    owner_id = (select auth.uid())
    or horsegpt.can_act_for(owner_id)
    or (horsegpt.is_member() and (
          (horsegpt.is_admin() and visibility <> 'private')
          or (hidden_at is null and not horsegpt.blocked_by_me(owner_id) and horsegpt.account_active(owner_id)
              and (visibility = 'members' or (visibility = 'team' and horsegpt.is_team_member(id)))))));
drop policy if exists profiles_insert on horsegpt.profiles;
create policy profiles_insert on horsegpt.profiles for insert to authenticated
  with check ((owner_id = (select auth.uid()) or horsegpt.can_act_for(owner_id)) and horsegpt.is_member()
              and claim_status = 'claimed');
drop policy if exists profiles_update on horsegpt.profiles;
create policy profiles_update on horsegpt.profiles for update to authenticated
  using (claim_status <> 'unclaimed'
         and (owner_id = (select auth.uid()) or horsegpt.can_act_for(owner_id) or horsegpt.is_team_admin(id)))
  with check (owner_id = (select auth.uid()) or horsegpt.can_act_for(owner_id) or horsegpt.is_team_admin(id));
drop policy if exists profiles_delete on horsegpt.profiles;
create policy profiles_delete on horsegpt.profiles for delete to authenticated
  using (claim_status <> 'unclaimed' and (owner_id = (select auth.uid()) or horsegpt.can_act_for(owner_id)));

-- Owner, claim status, badge and upload link change only through the claim / admin functions.
create or replace function horsegpt.guard_profile_fields()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (new.owner_id is distinct from old.owner_id or new.claim_status is distinct from old.claim_status
      or new.verified_at is distinct from old.verified_at or new.verified_by is distinct from old.verified_by
      or new.made_from_upload_id is distinct from old.made_from_upload_id)
     and coalesce(current_setting('horsegpt.allow_page_admin', true), 'off') <> 'on' then
    raise exception 'Only the claim process or an admin can change that' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger profiles_guard_owner before update on horsegpt.profiles
  for each row execute function horsegpt.guard_profile_fields();

-- org_members rules: you see your own memberships; the team sees its list; only RPCs write.
create policy org_members_select on horsegpt.org_members for select to authenticated
  using (user_id = (select auth.uid()) or horsegpt.is_team_member(profile_id) or horsegpt.is_admin());
create policy org_members_delete_self on horsegpt.org_members for delete to authenticated
  using (user_id = (select auth.uid()));

-- delegates: the owner manages, the delegate can see the grant.
create policy delegates_select on horsegpt.delegates for select to authenticated
  using (owner_id = (select auth.uid()) or delegate_id = (select auth.uid()));
create policy delegates_insert on horsegpt.delegates for insert to authenticated
  with check (owner_id = (select auth.uid()) and horsegpt.is_member() and horsegpt.is_account(delegate_id)
              and not horsegpt.blocked_either(delegate_id));
create policy delegates_delete on horsegpt.delegates for delete to authenticated
  using (owner_id = (select auth.uid()) or delegate_id = (select auth.uid()));

-- follows: your own rows; other members see public follows of active, unblocked members.
create policy follows_select on horsegpt.follows for select to authenticated
  using (follower = (select auth.uid())
         or (not is_private and horsegpt.is_member() and horsegpt.account_active(follower)
             and not horsegpt.blocked_by_me(follower)));
create policy follows_insert on horsegpt.follows for insert to authenticated
  with check (
    follower = (select auth.uid()) and horsegpt.is_member() and source = 'manual'
    and case target_kind
      when 'member' then target_id <> (select auth.uid()) and horsegpt.account_active(target_id)
                         and not horsegpt.blocked_either(target_id)
      when 'profile' then exists (select 1 from horsegpt.profiles p where p.id = target_id
                                  and not horsegpt.has_blocked_me(p.owner_id))
      when 'animal' then exists (select 1 from horsegpt.animals an where an.id = target_id
                                 and not horsegpt.has_blocked_me(an.owner_id))
      else true end);
create policy follows_update on horsegpt.follows for update to authenticated
  using (follower = (select auth.uid())) with check (follower = (select auth.uid()));
create policy follows_delete on horsegpt.follows for delete to authenticated
  using (follower = (select auth.uid()));

-- mutes: own rows only.
create policy mutes_select on horsegpt.mutes for select to authenticated using (muter = (select auth.uid()));
create policy mutes_insert on horsegpt.mutes for insert to authenticated
  with check (muter = (select auth.uid()) and horsegpt.is_member());
create policy mutes_delete on horsegpt.mutes for delete to authenticated using (muter = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- page history (PRO-42): every change to a page is kept; owners, delegates, team admins and admins read it.
-- ---------------------------------------------------------------------------
create table horsegpt.page_revisions (
  id bigint primary key generated always as identity,
  page_id uuid not null references horsegpt.profiles (id) on delete cascade,
  changed_by uuid references auth.users (id) on delete set null,
  before jsonb not null,
  after jsonb not null,
  reason text check (reason is null or char_length(reason) <= 500),
  at timestamptz not null default now()
);
create index page_revisions_page_idx on horsegpt.page_revisions (page_id, at desc);
create index page_revisions_by_idx on horsegpt.page_revisions (changed_by);
alter table horsegpt.page_revisions enable row level security;
alter table horsegpt.page_revisions force row level security;
create policy page_revisions_select on horsegpt.page_revisions for select to authenticated
  using (horsegpt.is_admin() or exists (
    select 1 from horsegpt.profiles p where p.id = page_id
      and (p.owner_id = (select auth.uid()) or horsegpt.can_act_for(p.owner_id) or horsegpt.is_team_admin(p.id))));

create or replace function horsegpt.log_page_revision()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_b jsonb := to_jsonb(old) - 'updated_at'; v_a jsonb := to_jsonb(new) - 'updated_at';
begin
  if v_b <> v_a then
    insert into horsegpt.page_revisions (page_id, changed_by, before, after, reason)
    values (new.id, (select auth.uid()), v_b, v_a, nullif(current_setting('horsegpt.change_reason', true), ''));
  end if;
  return null;
end $$;
create trigger profiles_revision after update on horsegpt.profiles
  for each row execute function horsegpt.log_page_revision();

-- ---------------------------------------------------------------------------
-- claims (PRO-35..38)
-- ---------------------------------------------------------------------------
create table horsegpt.page_claims (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references horsegpt.profiles (id) on delete cascade,
  claimant uuid not null references auth.users (id) on delete cascade,
  proof_kind text not null check (proof_kind in ('domain_email', 'public_phone', 'website_code', 'record_match', 'this_is_me')),
  proof_note text check (proof_note is null or char_length(proof_note) <= 1000),
  website_code text unique,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'withdrawn')),
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  decision_note text check (decision_note is null or char_length(decision_note) <= 500),
  created_at timestamptz not null default now()
);
create index page_claims_page_idx on horsegpt.page_claims (page_id);
create index page_claims_claimant_idx on horsegpt.page_claims (claimant, created_at desc);
create index page_claims_decided_by_idx on horsegpt.page_claims (decided_by);
create unique index page_claims_one_pending on horsegpt.page_claims (page_id, claimant) where status = 'pending';
alter table horsegpt.page_claims enable row level security;
alter table horsegpt.page_claims force row level security;
create policy page_claims_select on horsegpt.page_claims for select to authenticated
  using (claimant = (select auth.uid()) or horsegpt.is_admin());

-- The uploads area calls this to find or make an unclaimed page for a name read off papers or results.
-- Same kind + same name (+ same state when given) among unclaimed pages = the same page (no duplicates).
create or replace function horsegpt.make_unclaimed_page(p_kind text, p_name text, p_city text default null,
  p_state text default null, p_upload uuid default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid; v_name text := btrim(coalesce(p_name, '')); v_state text := nullif(upper(btrim(coalesce(p_state, ''))), '');
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_kind not in ('farm', 'business', 'trainer', 'producer', 'event', 'organization', 'person') then
    raise exception 'HG_BAD_KIND: that kind of page cannot be made from an upload' using errcode = '22023';
  end if;
  if char_length(v_name) not between 2 and 120 then
    raise exception 'HG_BAD_NAME: name missing' using errcode = '22023';
  end if;
  select p.id into v_id from horsegpt.profiles p
  where p.kind::text = p_kind and lower(p.name) = lower(v_name)
    and p.claim_status in ('unclaimed', 'pending') and (v_state is null or p.state is not distinct from v_state)
  order by p.created_at limit 1;
  if v_id is not null then return v_id; end if;
  insert into horsegpt.profiles (kind, slug, name, city, state, owner_id, made_from_upload_id)
  values (p_kind::horsegpt.profile_kind,
          'page-' || encode(extensions.gen_random_bytes(6), 'hex'),
          v_name, nullif(btrim(coalesce(p_city, '')), ''), v_state, (select auth.uid()), p_upload)
  returning id into v_id;
  perform set_config('horsegpt.allow_page_admin', 'on', true);
  update horsegpt.profiles set claim_status = 'unclaimed' where id = v_id;
  perform set_config('horsegpt.allow_page_admin', 'off', true);
  return v_id;
end $$;

-- Claim a page. Returns the claim id and, for website proof, the code to put on the website.
create or replace function horsegpt.claim_page(p_page uuid, p_proof text, p_note text default null)
returns table (claim_id uuid, website_code text)
language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_page horsegpt.profiles%rowtype; v_id uuid; v_code text;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt.page_claims c
       where c.claimant = v_me and c.created_at > now() - interval '1 day') >= 5 then
    raise exception 'HG_CLAIM_LIMIT: 5 claims a day; try again tomorrow' using errcode = '54000';
  end if;
  select * into v_page from horsegpt.profiles p where p.id = p_page;
  if not found or v_page.visibility = 'private' or v_page.hidden_at is not null then
    raise exception 'HG_NOT_FOUND: page not found' using errcode = '22023';
  end if;
  if v_page.claim_status not in ('unclaimed', 'pending') then
    raise exception 'HG_ALREADY_CLAIMED: this page already has an owner; contact support' using errcode = '22023';
  end if;
  if p_proof not in ('domain_email', 'public_phone', 'website_code', 'record_match', 'this_is_me') then
    raise exception 'HG_BAD_PROOF: pick how you will prove it' using errcode = '22023';
  end if;
  if p_proof = 'website_code' then
    if v_page.website is null then
      raise exception 'HG_NO_WEBSITE: this page has no website; pick another proof' using errcode = '22023';
    end if;
    v_code := 'horsegpt-verify-' || encode(extensions.gen_random_bytes(10), 'hex');
  end if;
  insert into horsegpt.page_claims (page_id, claimant, proof_kind, proof_note, website_code)
  values (p_page, v_me, p_proof, nullif(left(btrim(coalesce(p_note, '')), 1000), ''), v_code)
  on conflict (page_id, claimant) where status = 'pending' do nothing
  returning id into v_id;
  if v_id is null then
    raise exception 'HG_CLAIM_OPEN: you already have a claim waiting on this page' using errcode = '23505';
  end if;
  perform set_config('horsegpt.allow_page_admin', 'on', true);
  update horsegpt.profiles set claim_status = 'pending' where id = p_page and claim_status = 'unclaimed';
  perform set_config('horsegpt.allow_page_admin', 'off', true);
  return query select v_id, v_code;
end $$;

create or replace function horsegpt.withdraw_claim(p_claim uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_page uuid;
begin
  update horsegpt.page_claims set status = 'withdrawn', decided_at = now()
  where id = p_claim and claimant = (select auth.uid()) and status = 'pending' returning page_id into v_page;
  if v_page is not null and not exists (select 1 from horsegpt.page_claims c where c.page_id = v_page and c.status = 'pending') then
    perform set_config('horsegpt.allow_page_admin', 'on', true);
    update horsegpt.profiles set claim_status = 'unclaimed' where id = v_page and claim_status = 'pending';
    perform set_config('horsegpt.allow_page_admin', 'off', true);
  end if;
end $$;

-- internal: approve a claim (owner moves to the claimant; other pending claims on the page are rejected)
create or replace function horsegpt.approve_claim_internal(p_claim uuid, p_verify boolean, p_by uuid, p_note text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare c horsegpt.page_claims%rowtype;
begin
  select * into c from horsegpt.page_claims where id = p_claim for update;
  if not found or c.status <> 'pending' then
    raise exception 'HG_NOT_OPEN: this claim is already decided' using errcode = '22023';
  end if;
  update horsegpt.page_claims set status = 'approved', decided_by = p_by, decided_at = now(),
         decision_note = nullif(left(btrim(coalesce(p_note, '')), 500), '') where id = p_claim;
  update horsegpt.page_claims set status = 'rejected', decided_by = p_by, decided_at = now(),
         decision_note = 'Another claim on this page was approved'
   where page_id = c.page_id and status = 'pending';
  perform set_config('horsegpt.allow_page_admin', 'on', true);
  perform set_config('horsegpt.change_reason', 'claim approved', true);
  update horsegpt.profiles
     set owner_id = c.claimant,
         claim_status = case when p_verify then 'verified' else 'claimed' end,
         verified_at = case when p_verify then now() else verified_at end,
         verified_by = case when p_verify then p_by else verified_by end,
         photo_path = case when photo_path like c.claimant::text || '/%' then photo_path end
   where id = c.page_id;
  perform set_config('horsegpt.change_reason', '', true);
  perform set_config('horsegpt.allow_page_admin', 'off', true);
  perform horsegpt.notify(c.claimant, 'account', 'claim_approved', 'Your page claim was approved', null,
                          null, p_by, 'profile', c.page_id);
end $$;

-- Admin: approve (optionally with the Verified badge) or reject a claim.
create or replace function horsegpt.admin_decide_claim(p_claim uuid, p_decision text, p_note text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_page uuid;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can decide claims' using errcode = '42501'; end if;
  if p_decision in ('approve', 'verify') then
    perform horsegpt.approve_claim_internal(p_claim, p_decision = 'verify', (select auth.uid()), p_note);
  elsif p_decision = 'reject' then
    update horsegpt.page_claims set status = 'rejected', decided_by = (select auth.uid()), decided_at = now(),
           decision_note = nullif(left(btrim(coalesce(p_note, '')), 500), '')
     where id = p_claim and status = 'pending' returning page_id into v_page;
    if v_page is null then raise exception 'HG_NOT_OPEN: this claim is already decided' using errcode = '22023'; end if;
    if not exists (select 1 from horsegpt.page_claims c where c.page_id = v_page and c.status = 'pending') then
      perform set_config('horsegpt.allow_page_admin', 'on', true);
      update horsegpt.profiles set claim_status = 'unclaimed' where id = v_page and claim_status = 'pending';
      perform set_config('horsegpt.allow_page_admin', 'off', true);
    end if;
  else
    raise exception 'Unknown decision' using errcode = '22023';
  end if;
end $$;

-- Server (edge function claim-website-check) found the code on the page's website: approve + verify.
create or replace function horsegpt.service_verify_website_claim(p_claim uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not exists (select 1 from horsegpt.page_claims c where c.id = p_claim and c.proof_kind = 'website_code') then
    raise exception 'Not a website claim' using errcode = '22023';
  end if;
  perform horsegpt.approve_claim_internal(p_claim, true, null, 'website code found');
end $$;

-- The website and code a server check needs (service role only).
create or replace function horsegpt.service_claim_website(p_claim uuid)
returns table (website text, website_code text)
language sql stable security definer set search_path = '' as $$
  select p.website, c.website_code from horsegpt.page_claims c join horsegpt.profiles p on p.id = c.page_id
  where c.id = p_claim and c.status = 'pending' and c.proof_kind = 'website_code';
$$;

-- Admin: the claim queue.
create or replace function horsegpt.admin_claims(p_status text default 'pending')
returns table (id uuid, page_id uuid, page_name text, page_kind text, claimant uuid, claimant_name text,
               claimant_member_no bigint, proof_kind text, proof_note text, status text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can see claims' using errcode = '42501'; end if;
  return query
    select c.id, c.page_id, p.name, p.kind::text, c.claimant, a.first_name || ' ' || a.last_name, a.member_no,
           c.proof_kind, c.proof_note, c.status, c.created_at
    from horsegpt.page_claims c join horsegpt.profiles p on p.id = c.page_id
    left join horsegpt.accounts a on a.user_id = c.claimant
    where c.status = coalesce(p_status, c.status) order by c.created_at limit 500;
end $$;

-- Admin: give or take away the Verified badge.
create or replace function horsegpt.admin_set_verified(p_page uuid, p_on boolean)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can verify pages' using errcode = '42501'; end if;
  perform set_config('horsegpt.allow_page_admin', 'on', true);
  update horsegpt.profiles
     set verified_at = case when p_on then now() end, verified_by = case when p_on then (select auth.uid()) end,
         claim_status = case when p_on then 'verified' when claim_status = 'verified' then 'claimed' else claim_status end
   where id = p_page and claim_status <> 'unclaimed';
  perform set_config('horsegpt.allow_page_admin', 'off', true);
end $$;

-- Admin account reclaim (PRO-50): hand a page to another member, with a reason kept in the page history.
create or replace function horsegpt.admin_reassign_page(p_page uuid, p_new_owner uuid, p_reason text)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can move a page' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception 'HG_REASON: write a reason' using errcode = '22023';
  end if;
  if not exists (select 1 from horsegpt.accounts where user_id = p_new_owner) then
    raise exception 'New owner is not a member' using errcode = '22023';
  end if;
  perform set_config('horsegpt.allow_page_admin', 'on', true);
  perform set_config('horsegpt.change_reason', left(btrim(p_reason), 500), true);
  update horsegpt.profiles set owner_id = p_new_owner,
         claim_status = case when claim_status in ('unclaimed', 'pending') then 'claimed' else claim_status end,
         photo_path = case when photo_path like p_new_owner::text || '/%' then photo_path end
   where id = p_page;
  perform set_config('horsegpt.change_reason', '', true);
  perform set_config('horsegpt.allow_page_admin', 'off', true);
  if not found then raise exception 'Page not found' using errcode = '22023'; end if;
end $$;

-- ---------------------------------------------------------------------------
-- handles (PRO-39): one @name space for members, pages and horses
-- ---------------------------------------------------------------------------
create table horsegpt.handles (
  handle text primary key check (handle ~ '^[a-z0-9_]{3,30}$'),
  target_kind text not null check (target_kind in ('member', 'profile', 'animal')),
  target_id uuid not null,
  owner_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (target_kind, target_id)
);
create index handles_owner_idx on horsegpt.handles (owner_id);
alter table horsegpt.handles enable row level security;
alter table horsegpt.handles force row level security;
create policy handles_select on horsegpt.handles for select to authenticated
  using (owner_id = (select auth.uid())
         or (horsegpt.is_member() and horsegpt.account_active(owner_id) and not horsegpt.blocked_by_me(owner_id)));
create policy handles_delete on horsegpt.handles for delete to authenticated
  using (owner_id = (select auth.uid()));

create or replace function horsegpt.set_handle(p_kind text, p_target uuid, p_handle text)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_h text := lower(btrim(coalesce(p_handle, ''))); v_owner uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if v_h !~ '^[a-z0-9_]{3,30}$' then
    raise exception 'HG_BAD_HANDLE: 3 to 30 letters, numbers or _' using errcode = '22023';
  end if;
  if v_h in ('admin', 'admins', 'horsegpt', 'support', 'help', 'yalls', 'yallsai', 'official', 'staff', 'moderator', 'security', 'billing') then
    raise exception 'HG_HANDLE_TAKEN: that handle is taken' using errcode = '23505';
  end if;
  if p_kind = 'member' then
    if p_target <> v_me then raise exception 'Not yours' using errcode = '42501'; end if;
    v_owner := v_me;
  elsif p_kind = 'profile' then
    select p.owner_id into v_owner from horsegpt.profiles p
    where p.id = p_target and not p.is_minor and p.claim_status <> 'unclaimed'
      and (p.owner_id = v_me or horsegpt.can_act_for(p.owner_id) or horsegpt.is_team_admin(p.id));
  elsif p_kind = 'animal' then
    select an.owner_id into v_owner from horsegpt.animals an where an.id = p_target and an.owner_id = v_me;
  else
    raise exception 'HG_BAD_KIND' using errcode = '22023';
  end if;
  if v_owner is null then raise exception 'Not yours' using errcode = '42501'; end if;
  if exists (select 1 from horsegpt.handles h where h.handle = v_h and not (h.target_kind = p_kind and h.target_id = p_target)) then
    raise exception 'HG_HANDLE_TAKEN: that handle is taken' using errcode = '23505';
  end if;
  insert into horsegpt.handles (handle, target_kind, target_id, owner_id) values (v_h, p_kind, p_target, v_owner)
  on conflict (target_kind, target_id) do update set handle = excluded.handle, created_at = now();
  return v_h;
end $$;

-- ---------------------------------------------------------------------------
-- teams (PRO-44/45)
-- ---------------------------------------------------------------------------
-- Add an existing member to a page's team by member number (they accept). Team admins only.
create or replace function horsegpt.team_add_member(p_profile uuid, p_member_no bigint, p_role text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_user uuid;
begin
  if not horsegpt.is_team_admin(p_profile) then raise exception 'Only the page owner or a team admin can add people' using errcode = '42501'; end if;
  if p_role not in ('admin', 'staff', 'client', 'vet', 'viewer') then raise exception 'HG_BAD_ROLE' using errcode = '22023'; end if;
  select a.user_id into v_user from horsegpt.accounts a where a.member_no = p_member_no and a.status = 'active';
  if v_user is null or horsegpt.blocked_either(v_user) then raise exception 'HG_NOT_FOUND: member not found' using errcode = '22023'; end if;
  if exists (select 1 from horsegpt.profiles p where p.id = p_profile and p.owner_id = v_user) then
    raise exception 'HG_OWNER: that member owns this page' using errcode = '22023';
  end if;
  insert into horsegpt.org_members (profile_id, user_id, role, status, added_by)
  values (p_profile, v_user, p_role, 'invited', (select auth.uid()))
  on conflict (profile_id, user_id) do update set role = excluded.role;
  perform horsegpt.notify(v_user, 'account', 'team_invite', 'You were added to a team', null, null,
                          (select auth.uid()), 'profile', p_profile);
  return v_user;
end $$;

create or replace function horsegpt.team_accept(p_profile uuid)
returns void language sql volatile security definer set search_path = '' as $$
  update horsegpt.org_members set status = 'active'
  where profile_id = p_profile and user_id = (select auth.uid()) and status = 'invited' and horsegpt.is_member();
$$;

create or replace function horsegpt.team_set_role(p_profile uuid, p_user uuid, p_role text)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not horsegpt.is_team_admin(p_profile) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_role not in ('admin', 'staff', 'client', 'vet', 'viewer') then raise exception 'HG_BAD_ROLE' using errcode = '22023'; end if;
  update horsegpt.org_members set role = p_role where profile_id = p_profile and user_id = p_user;
end $$;

create or replace function horsegpt.team_remove(p_profile uuid, p_user uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not (horsegpt.is_team_admin(p_profile) or p_user = (select auth.uid())) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  delete from horsegpt.org_members where profile_id = p_profile and user_id = p_user;
end $$;

-- The team list of a page, for its members.
create or replace function horsegpt.team_list(p_profile uuid)
returns table (user_id uuid, member_no bigint, display_name text, role text, status text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (horsegpt.is_team_member(p_profile) or horsegpt.is_admin()) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return query
    select p.owner_id, a.member_no, horsegpt.display_name(p.owner_id), 'owner'::text, 'active'::text, p.created_at
    from horsegpt.profiles p join horsegpt.accounts a on a.user_id = p.owner_id where p.id = p_profile
    union all
    select m.user_id, a.member_no, horsegpt.display_name(m.user_id), m.role, m.status, m.created_at
    from horsegpt.org_members m join horsegpt.accounts a on a.user_id = m.user_id where m.profile_id = p_profile;
end $$;

-- ---------------------------------------------------------------------------
-- directory (PRO-34). Members under 18 are left out of search unless the searcher is connected to them (pick).
-- ---------------------------------------------------------------------------
create or replace function horsegpt.member_search(p_q text, p_limit int default 20)
returns table (user_id uuid, member_no bigint, display_name text, roles text[], city text, residence_state text, photo_path text)
language plpgsql stable security definer set search_path = '' as $$
declare v_q text := lower(btrim(coalesce(p_q, ''))); v_me uuid := (select auth.uid());
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if char_length(v_q) < 2 then return; end if;
  return query
    select c.*
    from horsegpt.accounts a, lateral horsegpt.member_card(a.user_id) c
    where a.status = 'active' and a.user_id <> v_me
      and not horsegpt.blocked_either(a.user_id)
      and (a.adult_on is null or a.adult_on <= current_date or horsegpt.is_connected(v_me, a.user_id))
      and (position(v_q in lower(a.first_name || ' ' || a.last_name)) > 0
           or position(v_q in lower(coalesce(a.competes_as, ''))) > 0
           or a.member_no::text = v_q)
    order by a.first_name, a.last_name
    limit greatest(1, least(coalesce(p_limit, 20), 50));
end $$;

-- Page directory: runs with the caller's own read rules; minors' rider pages are left out.
create or replace function horsegpt.page_search(p_q text, p_kinds text[] default null, p_state text default null,
  p_limit int default 20)
returns table (id uuid, kind text, slug text, name text, city text, state text, photo_path text, claim_status text,
               verified boolean, disambiguation text)
language sql stable set search_path = '' as $$
  select p.id, p.kind::text, p.slug, p.name, p.city, p.state, p.photo_path, p.claim_status, p.verified_at is not null,
         p.disambiguation
  from horsegpt.profiles p
  where char_length(btrim(coalesce(p_q, ''))) >= 2
    and position(lower(btrim(p_q)) in lower(p.name)) > 0
    and not p.is_minor
    and (p_kinds is null or p.kind::text = any (p_kinds))
    and (p_state is null or p.state = upper(p_state))
  order by p.name
  limit greatest(1, least(coalesce(p_limit, 20), 50));
$$;

-- ===========================================================================
-- 3. SETUP CHAT (PRO-03..21)
-- ===========================================================================
-- The question tree from setup-questions.json, stored as data (members read; admins edit).
create table horsegpt.setup_questions (
  id text primary key check (id ~ '^[A-Z][0-9]{1,2}[a-z]?$'),
  role text not null check (role in ('rider', 'trainer', 'owner', 'breeder', 'producer', 'farm', 'business', 'fan')),
  sort int not null,
  ask text not null check (char_length(ask) <= 300),
  fills text,
  multi boolean not null default false,
  spec jsonb not null,
  active boolean not null default true
);
create table horsegpt.setup_lists (
  name text primary key check (name ~ '^[a-z_]{2,40}$'),
  items jsonb not null
);
alter table horsegpt.setup_questions enable row level security;
alter table horsegpt.setup_questions force row level security;
alter table horsegpt.setup_lists enable row level security;
alter table horsegpt.setup_lists force row level security;
create policy setup_questions_member_select on horsegpt.setup_questions for select to authenticated using (horsegpt.is_member());
create policy setup_questions_admin_insert on horsegpt.setup_questions for insert to authenticated with check (horsegpt.is_admin());
create policy setup_questions_admin_update on horsegpt.setup_questions for update to authenticated
  using (horsegpt.is_admin()) with check (horsegpt.is_admin());
create policy setup_questions_admin_delete on horsegpt.setup_questions for delete to authenticated using (horsegpt.is_admin());
create policy setup_lists_member_select on horsegpt.setup_lists for select to authenticated using (horsegpt.is_member());
create policy setup_lists_admin_insert on horsegpt.setup_lists for insert to authenticated with check (horsegpt.is_admin());
create policy setup_lists_admin_update on horsegpt.setup_lists for update to authenticated
  using (horsegpt.is_admin()) with check (horsegpt.is_admin());
create policy setup_lists_admin_delete on horsegpt.setup_lists for delete to authenticated using (horsegpt.is_admin());

-- One answer per member per question. skipped = the member tapped Skip for now.
create table horsegpt.setup_answers (
  user_id uuid not null references auth.users (id) on delete cascade,
  question_id text not null references horsegpt.setup_questions (id) on delete cascade,
  answer jsonb,
  skipped boolean not null default false,
  session_id uuid not null,
  answered_at timestamptz not null default now(),
  primary key (user_id, question_id),
  constraint setup_answers_size check (answer is null or pg_column_size(answer) <= 8000)
);
create index setup_answers_question_idx on horsegpt.setup_answers (question_id);
-- The "Add later" list on the profile.
create table horsegpt.add_later (
  user_id uuid not null references auth.users (id) on delete cascade,
  question_id text not null references horsegpt.setup_questions (id) on delete cascade,
  created_at timestamptz not null default now(),
  remind_at timestamptz,
  reminded_at timestamptz,
  done_at timestamptz,
  primary key (user_id, question_id)
);
create index add_later_question_idx on horsegpt.add_later (question_id);
create index add_later_remind_idx on horsegpt.add_later (remind_at) where remind_at is not null and done_at is null;
-- Progress through the current setup session ("Question 4 of about 7").
create table horsegpt.setup_progress (
  user_id uuid primary key references auth.users (id) on delete cascade,
  session_id uuid not null default gen_random_uuid(),
  setup_for text not null default 'self' check (setup_for in ('self', 'child')),
  asked int not null default 0 check (asked between 0 and 1000),
  estimated_total int not null default 7 check (estimated_total between 1 and 50),
  started_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  finished_at timestamptz
);
alter table horsegpt.setup_answers enable row level security;
alter table horsegpt.setup_answers force row level security;
alter table horsegpt.add_later enable row level security;
alter table horsegpt.add_later force row level security;
alter table horsegpt.setup_progress enable row level security;
alter table horsegpt.setup_progress force row level security;
create policy setup_answers_own on horsegpt.setup_answers for select to authenticated using (user_id = (select auth.uid()));
create policy add_later_own on horsegpt.add_later for select to authenticated using (user_id = (select auth.uid()));
create policy setup_progress_own on horsegpt.setup_progress for select to authenticated using (user_id = (select auth.uid()));

-- Start (or restart) a setup session. Questions skipped in an earlier session may be asked again.
create or replace function horsegpt.setup_start(p_estimated_total int default 7)
returns table (session_id uuid, asked int, estimated_total int, answered text[], add_later text[])
language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  insert into horsegpt.setup_progress (user_id, estimated_total)
  values (v_me, greatest(1, least(coalesce(p_estimated_total, 7), 50)))
  on conflict (user_id) do update
    set session_id = gen_random_uuid(), asked = 0, estimated_total = excluded.estimated_total,
        started_at = now(), updated_at = now(), finished_at = null;
  return query
    select sp.session_id, sp.asked, sp.estimated_total,
           coalesce((select array_agg(sa.question_id order by sa.question_id) from horsegpt.setup_answers sa
                     where sa.user_id = v_me and not sa.skipped), '{}'),
           coalesce((select array_agg(al.question_id order by al.question_id) from horsegpt.add_later al
                     where al.user_id = v_me and al.done_at is null), '{}')
    from horsegpt.setup_progress sp where sp.user_id = v_me;
end $$;

-- Save one answer (or a skip). Rules:
--   * a question already answered or skipped in THIS session is not taken again ('already');
--   * the chat asks at most 8 questions; past the cap the question goes to Add later ('capped');
--   * a skip goes to Add later ('skipped'); an answer clears it from Add later ('saved').
--   * R0 "who is this account for" sets setup_for; R2 with {"competes_as": "..."} sets accounts.competes_as.
create or replace function horsegpt.setup_answer(p_question text, p_answer jsonb default null, p_skip boolean default false,
  p_estimated_total int default null)
returns table (status text, asked int, estimated_total int)
language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_p horsegpt.setup_progress%rowtype; v_status text;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not exists (select 1 from horsegpt.setup_questions q where q.id = p_question and q.active) then
    raise exception 'HG_BAD_QUESTION: unknown question' using errcode = '22023';
  end if;
  select * into v_p from horsegpt.setup_progress sp where sp.user_id = v_me for update;
  if not found then
    insert into horsegpt.setup_progress (user_id) values (v_me) returning * into v_p;
  end if;
  if p_estimated_total is not null then
    v_p.estimated_total := greatest(1, least(p_estimated_total, 50));
  end if;
  if exists (select 1 from horsegpt.setup_answers sa
             where sa.user_id = v_me and sa.question_id = p_question and sa.session_id = v_p.session_id) then
    v_status := 'already';
  elsif coalesce(p_skip, false) then
    insert into horsegpt.setup_answers (user_id, question_id, answer, skipped, session_id)
    values (v_me, p_question, null, true, v_p.session_id)
    on conflict (user_id, question_id) do update
      set skipped = true, session_id = excluded.session_id, answered_at = now()
      where horsegpt.setup_answers.skipped;  -- a skip never wipes an earlier real answer
    insert into horsegpt.add_later (user_id, question_id) values (v_me, p_question)
    on conflict (user_id, question_id) do update set done_at = null;
    v_p.asked := v_p.asked + 1;
    v_status := 'skipped';
  elsif v_p.asked >= 8 and v_p.finished_at is null then
    insert into horsegpt.add_later (user_id, question_id) values (v_me, p_question)
    on conflict (user_id, question_id) do update set done_at = null;
    v_status := 'capped';
  else
    if p_answer is null then raise exception 'HG_NO_ANSWER: answer or skip' using errcode = '22023'; end if;
    insert into horsegpt.setup_answers (user_id, question_id, answer, skipped, session_id)
    values (v_me, p_question, p_answer, false, v_p.session_id)
    on conflict (user_id, question_id) do update
      set answer = excluded.answer, skipped = false, session_id = excluded.session_id, answered_at = now();
    update horsegpt.add_later set done_at = now() where user_id = v_me and question_id = p_question and done_at is null;
    if p_question = 'R0' then
      v_p.setup_for := case when p_answer::text ilike '%parent%' or p_answer ->> 'for' = 'child' then 'child' else 'self' end;
    elsif p_question = 'R2' and nullif(btrim(coalesce(p_answer ->> 'competes_as', '')), '') is not null then
      update horsegpt.accounts set competes_as = left(btrim(p_answer ->> 'competes_as'), 80) where user_id = v_me;
    end if;
    v_p.asked := v_p.asked + 1;
    v_status := 'saved';
  end if;
  update horsegpt.setup_progress
     set asked = v_p.asked, estimated_total = greatest(v_p.estimated_total, v_p.asked), setup_for = v_p.setup_for,
         updated_at = now()
   where user_id = v_me;
  return query select v_status, sp.asked, sp.estimated_total from horsegpt.setup_progress sp where sp.user_id = v_me;
end $$;

-- "Save my profile": marks setup done.
create or replace function horsegpt.setup_finish()
returns timestamptz language plpgsql volatile security definer set search_path = '' as $$
declare v_at timestamptz := now();
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  update horsegpt.accounts set setup_done_at = coalesce(setup_done_at, v_at) where user_id = (select auth.uid());
  update horsegpt.setup_progress set finished_at = v_at, updated_at = v_at where user_id = (select auth.uid());
  return v_at;
end $$;

-- Add later list: mark done, or ask for a reminder.
create or replace function horsegpt.add_later_set(p_question text, p_done boolean default false, p_remind_at timestamptz default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  update horsegpt.add_later
     set done_at = case when p_done then now() else done_at end,
         remind_at = coalesce(p_remind_at, remind_at), reminded_at = case when p_remind_at is not null then null else reminded_at end
   where user_id = (select auth.uid()) and question_id = p_question;
end $$;

-- ===========================================================================
-- 4. YOUTH: parent-managed child riders (under 13), guardian links, consent  (all in the lockbox)
-- ===========================================================================
create table horsegpt_lockbox.child_riders (
  id uuid primary key default gen_random_uuid(),
  guardian_link uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  first_name text not null check (char_length(btrim(first_name)) between 1 and 60),
  last_name text not null check (char_length(btrim(last_name)) between 1 and 60),
  thirteen_on date not null,
  adult_on date not null,
  show_full_name boolean not null default false,
  profile_id uuid references horsegpt.profiles (id) on delete set null,
  release_invite_id uuid references horsegpt.invite_links (id) on delete set null,
  moved_to_user uuid references auth.users (id) on delete set null,
  moved_at timestamptz,
  adult_notice_at timestamptz,
  created_at timestamptz not null default now()
);
create index child_riders_guardian_idx on horsegpt_lockbox.child_riders (guardian_link);
create index child_riders_profile_idx on horsegpt_lockbox.child_riders (profile_id);
create index child_riders_release_idx on horsegpt_lockbox.child_riders (release_invite_id);

create table horsegpt_lockbox.guardian_links (
  id uuid primary key default gen_random_uuid(),
  guardian_link uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  child_id uuid references horsegpt_lockbox.child_riders (id) on delete cascade,
  minor_link uuid references horsegpt_lockbox.links (link_id) on delete cascade,
  relationship text not null default 'parent' check (relationship in ('parent', 'legal_guardian')),
  approved_at timestamptz,
  ended_at timestamptz,
  end_reason text check (end_reason is null or end_reason in ('moved_to_own_account', 'removed', 'turned_18', 'admin')),
  created_at timestamptz not null default now(),
  constraint guardian_links_one_minor check ((child_id is null) <> (minor_link is null))
);
create index guardian_links_guardian_idx on horsegpt_lockbox.guardian_links (guardian_link);
create index guardian_links_child_idx on horsegpt_lockbox.guardian_links (child_id);
create index guardian_links_minor_idx on horsegpt_lockbox.guardian_links (minor_link);

create table horsegpt_lockbox.consent_records (
  id uuid primary key default gen_random_uuid(),
  link_id uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  child_id uuid references horsegpt_lockbox.child_riders (id) on delete set null,
  purpose text not null check (purpose in ('child_account', 'child_photos', 'child_full_name')),
  version text not null check (char_length(version) between 1 and 40),
  given_at timestamptz not null default now(),
  withdrawn_at timestamptz
);
create index consent_records_link_idx on horsegpt_lockbox.consent_records (link_id);
create index consent_records_child_idx on horsegpt_lockbox.consent_records (child_id);

alter table horsegpt_lockbox.child_riders enable row level security;
alter table horsegpt_lockbox.child_riders force row level security;
alter table horsegpt_lockbox.guardian_links enable row level security;
alter table horsegpt_lockbox.guardian_links force row level security;
alter table horsegpt_lockbox.consent_records enable row level security;
alter table horsegpt_lockbox.consent_records force row level security;
-- No policies, no grants: reached only through the functions below.

-- Initials for a young rider's page: "J. D."
create or replace function horsegpt.initials(p_first text, p_last text)
returns text language sql immutable set search_path = '' as $$
  select coalesce(nullif(upper(substring(p_first from '[A-Za-z]')), '') || '.', 'X.') || ' ' ||
         coalesce(nullif(upper(substring(p_last from '[A-Za-z]')), '') || '.', 'X.');
$$;

-- A parent (18+) adds a child rider under their own account. The child has no login.
-- The birth date is used to work out ages and is not stored.
create or replace function horsegpt.guardian_add_child(p_first text, p_last text, p_birth_date date, p_consent_version text)
returns table (child_id uuid, profile_id uuid, slug text)
language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_link uuid := horsegpt_lockbox.my_link(); v_child uuid; v_prof uuid; v_slug text;
begin
  if v_link is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if horsegpt.is_minor_account(v_me) then
    raise exception 'HG_ADULT_ONLY: a parent or guardian 18 or older adds a child' using errcode = '42501';
  end if;
  if p_birth_date is null or p_birth_date > current_date or p_birth_date < current_date - interval '18 years' then
    raise exception 'HG_CHILD_AGE: child riders are under 18; 18 and older get their own account' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_consent_version, ''))) = 0 then
    raise exception 'HG_CONSENT: the parent must agree first' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt_lockbox.child_riders c where c.guardian_link = v_link and c.moved_at is null) >= 10 then
    raise exception 'HG_CHILD_LIMIT: 10 child riders per parent' using errcode = '54000';
  end if;
  v_slug := 'rider-' || encode(extensions.gen_random_bytes(6), 'hex');
  insert into horsegpt.profiles (kind, slug, name, is_minor, owner_id)
  values ('rider', v_slug, horsegpt.initials(p_first, p_last), true, v_me) returning id into v_prof;
  insert into horsegpt_lockbox.child_riders (guardian_link, first_name, last_name, thirteen_on, adult_on, profile_id)
  values (v_link, btrim(p_first), btrim(p_last), (p_birth_date + interval '13 years')::date,
          (p_birth_date + interval '18 years')::date, v_prof)
  returning id into v_child;
  insert into horsegpt_lockbox.guardian_links (guardian_link, child_id, approved_at) values (v_link, v_child, now());
  insert into horsegpt_lockbox.consent_records (link_id, child_id, purpose, version)
  values (v_link, v_child, 'child_account', left(btrim(p_consent_version), 40));
  return query select v_child, v_prof, v_slug;
end $$;

create or replace function horsegpt.my_children()
returns table (child_id uuid, first_name text, last_name text, profile_id uuid, slug text, show_full_name boolean,
               thirteen_on date, adult_on date, can_move boolean, moved_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, c.first_name, c.last_name, c.profile_id, p.slug, c.show_full_name, c.thirteen_on, c.adult_on,
         c.thirteen_on <= current_date and c.moved_at is null, c.moved_at
  from horsegpt_lockbox.child_riders c left join horsegpt.profiles p on p.id = c.profile_id
  where c.guardian_link = horsegpt_lockbox.my_link()
  order by c.created_at;
$$;

-- Parent edits the child's private name or the "show full name" switch (the switch is recorded with consent;
-- the rider page stays initials-only until the attorney check on minors' names is done).
create or replace function horsegpt.guardian_update_child(p_child uuid, p_first text default null, p_last text default null,
  p_show_full_name boolean default null, p_consent_version text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_link uuid := horsegpt_lockbox.my_link(); c horsegpt_lockbox.child_riders%rowtype;
begin
  select * into c from horsegpt_lockbox.child_riders where id = p_child and guardian_link = v_link and moved_at is null for update;
  if not found then raise exception 'Not your child rider' using errcode = '42501'; end if;
  if p_show_full_name is true and not c.show_full_name then
    if char_length(btrim(coalesce(p_consent_version, ''))) = 0 then
      raise exception 'HG_CONSENT: agree first' using errcode = '22023';
    end if;
    insert into horsegpt_lockbox.consent_records (link_id, child_id, purpose, version)
    values (v_link, p_child, 'child_full_name', left(btrim(p_consent_version), 40));
  elsif p_show_full_name is false and c.show_full_name then
    update horsegpt_lockbox.consent_records set withdrawn_at = now()
     where child_id = p_child and purpose = 'child_full_name' and withdrawn_at is null;
  end if;
  update horsegpt_lockbox.child_riders
     set first_name = coalesce(nullif(btrim(p_first), ''), first_name),
         last_name = coalesce(nullif(btrim(p_last), ''), last_name),
         show_full_name = coalesce(p_show_full_name, show_full_name)
   where id = p_child;
  update horsegpt.profiles set name = (select horsegpt.initials(c2.first_name, c2.last_name)
                                       from horsegpt_lockbox.child_riders c2 where c2.id = p_child)
   where id = c.profile_id;
end $$;

-- Parent removes a child rider: the page goes, consent is marked withdrawn, the tie is ended (kept with dates).
create or replace function horsegpt.guardian_remove_child(p_child uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_link uuid := horsegpt_lockbox.my_link(); v_prof uuid;
begin
  select profile_id into v_prof from horsegpt_lockbox.child_riders
  where id = p_child and guardian_link = v_link and moved_at is null;
  if not found then raise exception 'Not your child rider' using errcode = '42501'; end if;
  update horsegpt_lockbox.consent_records set withdrawn_at = now() where child_id = p_child and withdrawn_at is null;
  update horsegpt_lockbox.guardian_links set ended_at = now(), end_reason = 'removed' where child_id = p_child and ended_at is null;
  delete from horsegpt.profiles where id = v_prof;
  update horsegpt_lockbox.child_riders set first_name = 'Removed', last_name = 'Removed' where id = p_child;
end $$;

-- Parent sends the child (13 or older) a one-time invite tied to the child's email. When the child signs up
-- with it, the rider page and its history move to the child's own account (handle_new_user does the move).
create or replace function horsegpt.guardian_release_child(p_child uuid, p_email text)
returns table (id uuid, code text, expires_at timestamptz)
language plpgsql volatile security definer set search_path = '' as $$
declare v_link uuid := horsegpt_lockbox.my_link(); c horsegpt_lockbox.child_riders%rowtype; v_inv record;
begin
  select * into c from horsegpt_lockbox.child_riders ch where ch.id = p_child and ch.guardian_link = v_link and ch.moved_at is null;
  if not found then raise exception 'Not your child rider' using errcode = '42501'; end if;
  if c.thirteen_on > current_date then
    raise exception 'HG_UNDER_13: a child can have their own account from age 13' using errcode = '22023';
  end if;
  select * into v_inv from horsegpt.create_invite(p_email, 'Own account for ' || horsegpt.initials(c.first_name, c.last_name), 'email');
  update horsegpt_lockbox.child_riders set release_invite_id = v_inv.id where horsegpt_lockbox.child_riders.id = p_child;
  return query select v_inv.id, v_inv.code, v_inv.expires_at;
end $$;

-- ===========================================================================
-- 5. INVITES: notes, team invites, share links, resend, preview, reminders, downline
-- ===========================================================================
alter table horsegpt.invite_links
  add column team_profile_id uuid references horsegpt.profiles (id) on delete set null,
  add column team_role text check (team_role is null or team_role in ('admin', 'staff', 'client', 'vet', 'viewer')),
  add column expiry_reminded_at timestamptz,
  add column unopened_reminded_at timestamptz;
create index invite_links_team_profile_idx on horsegpt.invite_links (team_profile_id);
create index invite_links_creator_created_idx on horsegpt.invite_links (created_by, created_at desc);
-- 'share' = made when someone typed their email on a member's share link.
alter table horsegpt.invite_links drop constraint if exists invite_links_channel_check;
alter table horsegpt.invite_links add constraint invite_links_channel_check
  check (channel in ('copy', 'text', 'email', 'qr', 'other', 'share'));

-- INV-17: the personal note sits with the email in the lockbox.
alter table horsegpt_lockbox.invite_contacts
  add column note text check (note is null or char_length(note) <= 500);

create or replace function horsegpt.invite_set_note(p_id uuid, p_note text)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not exists (select 1 from horsegpt.invite_links i
                 where i.id = p_id and i.created_by = (select auth.uid()) and i.used_at is null and horsegpt.is_member()) then
    raise exception 'Not your invite' using errcode = '42501';
  end if;
  update horsegpt_lockbox.invite_contacts set note = nullif(left(btrim(coalesce(p_note, '')), 500), '') where invite_id = p_id;
end $$;

-- Join page (INV-18): for a live invite only, who invited you, their note, and the team page if any.
-- Holding the one-time code is the only key. Never says whether an email has an account.
create or replace function horsegpt.invite_preview(p_code text)
returns table (status text, inviter_name text, note text, team_page text)
language sql stable security definer set search_path = '' as $$
  select horsegpt.invite_status(p_code),
         case when horsegpt.invite_status(p_code) = 'ok' then
           (select a.first_name || ' ' || left(a.last_name, 1) || '.' from horsegpt.accounts a where a.user_id = i.created_by) end,
         case when horsegpt.invite_status(p_code) = 'ok' then c.note end,
         case when horsegpt.invite_status(p_code) = 'ok' then (select p.name from horsegpt.profiles p where p.id = i.team_profile_id) end
  from (select 1) one
  left join horsegpt.invite_links i on i.code = p_code
  left join horsegpt_lockbox.invite_contacts c on c.invite_id = i.id;
$$;

-- INV-15: send an expired or turned-off (never used) invite again in one tap. The old one stays as it was.
create or replace function horsegpt.invite_resend(p_id uuid)
returns table (id uuid, code text, expires_at timestamptz)
language plpgsql volatile security definer set search_path = '' as $$
declare v_old horsegpt.invite_links%rowtype; v_email text; v_note text; v_new record;
begin
  select * into v_old from horsegpt.invite_links i where i.id = p_id;
  if not found or v_old.created_by is distinct from (select auth.uid()) or not horsegpt.is_member() then
    raise exception 'Not your invite' using errcode = '42501';
  end if;
  if v_old.used_at is not null then raise exception 'HG_INVITE_USED: this person already joined' using errcode = '22023'; end if;
  if v_old.revoked_at is null and v_old.expires_at >= now() then
    raise exception 'HG_INVITE_LIVE: this invite still works' using errcode = '22023';
  end if;
  select c.email, c.note into v_email, v_note from horsegpt_lockbox.invite_contacts c where c.invite_id = p_id;
  select * into v_new from horsegpt.create_invite(v_email, v_old.label, v_old.channel);
  update horsegpt.invite_links set team_profile_id = v_old.team_profile_id, team_role = v_old.team_role
   where horsegpt.invite_links.id = v_new.id;
  update horsegpt_lockbox.invite_contacts set note = v_note where invite_id = v_new.id;
  return query select v_new.id, v_new.code, v_new.expires_at;
end $$;

-- INV-25: team invite from a farm or business page; same one-time, email-tied invite plus the team role.
create or replace function horsegpt.create_team_invite(p_profile uuid, p_email text, p_role text, p_channel text default 'email')
returns table (id uuid, code text, expires_at timestamptz)
language plpgsql volatile security definer set search_path = '' as $$
declare v_new record;
begin
  if not horsegpt.is_team_admin(p_profile) then
    raise exception 'Only the page owner or a team admin can invite to the team' using errcode = '42501';
  end if;
  if p_role not in ('admin', 'staff', 'client', 'vet', 'viewer') then raise exception 'HG_BAD_ROLE' using errcode = '22023'; end if;
  select * into v_new from horsegpt.create_invite(p_email, 'Team', p_channel);
  update horsegpt.invite_links set team_profile_id = p_profile, team_role = p_role where horsegpt.invite_links.id = v_new.id;
  return query select v_new.id, v_new.code, v_new.expires_at;
end $$;

-- INV-06: one personal share link per member.
create table horsegpt.invite_share_links (
  user_id uuid primary key references auth.users (id) on delete cascade,
  code text not null unique
    default translate(encode(extensions.gen_random_bytes(9), 'base64'), '+/=', '-_')
    check (code ~ '^[A-Za-z0-9_-]{10,40}$'),
  opens int not null default 0 check (opens >= 0),
  invites_made int not null default 0 check (invites_made >= 0),
  disabled_at timestamptz,
  created_at timestamptz not null default now()
);
alter table horsegpt.invite_share_links enable row level security;
alter table horsegpt.invite_share_links force row level security;
create policy invite_share_links_select on horsegpt.invite_share_links for select to authenticated
  using (user_id = (select auth.uid()) or horsegpt.is_admin());

create or replace function horsegpt.my_share_link()
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_code text;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  insert into horsegpt.invite_share_links (user_id) values ((select auth.uid())) on conflict (user_id) do nothing;
  select s.code into v_code from horsegpt.invite_share_links s where s.user_id = (select auth.uid());
  return v_code;
end $$;

-- Share landing page (signed-out visitors may call): counts the open; answers 'ok' or 'unknown' only.
create or replace function horsegpt.share_open(p_code text)
returns text language plpgsql volatile security definer set search_path = '' as $$
begin
  update horsegpt.invite_share_links s set opens = least(s.opens + 1, 100000000)
  where s.code = p_code and s.disabled_at is null and horsegpt.account_active(s.user_id);
  return case when found then 'ok' else 'unknown' end;
end $$;

-- Server only (edge function invite-mailer, after a bot check): make a one-time invite for the typed email,
-- credited to the sharer. Counts toward the sharer's 25-a-day invite limit. Returns what the mailer needs.
create or replace function horsegpt.service_share_invite(p_code text, p_email text)
returns table (status text, invite_id uuid, invite_code text, email text, inviter_name text)
language plpgsql volatile security definer set search_path = '' as $$
declare v_email text := lower(btrim(coalesce(p_email, ''))); v_sharer uuid; v_id uuid; v_code text;
begin
  select s.user_id into v_sharer from horsegpt.invite_share_links s
  where s.code = p_code and s.disabled_at is null and horsegpt.account_active(s.user_id);
  if v_sharer is null then return query select 'unknown'::text, null::uuid, null::text, null::text, null::text; return; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 254 then
    return query select 'bad_email'::text, null::uuid, null::text, null::text, null::text; return;
  end if;
  if exists (select 1 from horsegpt.accounts a join auth.users u on u.id = a.user_id where lower(u.email) = v_email) then
    return query select 'member'::text, null::uuid, null::text, null::text, null::text; return;
  end if;
  if (select count(*) from horsegpt.invite_links i where i.created_by = v_sharer and i.created_at > now() - interval '1 day') >= 25
     and not exists (select 1 from horsegpt.admins ad where ad.user_id = v_sharer) then
    return query select 'limit'::text, null::uuid, null::text, null::text, null::text; return;
  end if;
  -- same email asked again on the same link while a live invite exists: reuse it
  select i.id, i.code into v_id, v_code from horsegpt.invite_links i
  where i.created_by = v_sharer and i.invitee_email_hash = horsegpt.email_hash(v_email)
    and horsegpt.invite_status(i.code) = 'ok' limit 1;
  if v_id is null then
    insert into horsegpt.invite_links (created_by, label, invitee_email_hash, channel)
    values (v_sharer, 'Share link', horsegpt.email_hash(v_email), 'share') returning id, code into v_id, v_code;
    insert into horsegpt_lockbox.invite_contacts (invite_id, email) values (v_id, v_email);
    update horsegpt.invite_share_links set invites_made = invites_made + 1 where user_id = v_sharer;
  end if;
  return query select 'ok'::text, v_id, v_code, v_email,
    (select a.first_name || ' ' || left(a.last_name, 1) || '.' from horsegpt.accounts a where a.user_id = v_sharer);
end $$;

-- Server only: what the mailer needs to email one invite (email, code, inviter's name, note).
create or replace function horsegpt.service_invite_for_mail(p_id uuid)
returns table (email text, code text, inviter_name text, note text, team_page text, status text)
language sql stable security definer set search_path = '' as $$
  select c.email, i.code,
         coalesce((select a.first_name || ' ' || a.last_name from horsegpt.accounts a where a.user_id = i.created_by), 'HorseGPT'),
         c.note, (select p.name from horsegpt.profiles p where p.id = i.team_profile_id), horsegpt.invite_status(i.code)
  from horsegpt.invite_links i join horsegpt_lockbox.invite_contacts c on c.invite_id = i.id where i.id = p_id;
$$;

-- Server only: the mailer sent it.
create or replace function horsegpt.service_mark_invite_sent(p_id uuid)
returns void language sql volatile security definer set search_path = '' as $$
  update horsegpt.invite_links set sent_at = coalesce(sent_at, now()),
         channel = case when channel = 'share' then 'share' else 'email' end
  where id = p_id;
$$;

-- Admin invite list: same columns as before; search now also matches member numbers (inviter or joiner).
create or replace function horsegpt.invite_list(p_search text default null)
returns table (id uuid, code text, email text, label text, channel text, inviter_id uuid, inviter_name text,
               created_at timestamptz, sent_at timestamptz, opened_at timestamptz, used_at timestamptz,
               used_by uuid, revoked_at timestamptz, expires_at timestamptz, status text)
language plpgsql stable security definer set search_path = '' as $$
declare v_q text := nullif(lower(btrim(coalesce(p_search, ''))), '');
begin
  if not horsegpt.is_admin() then
    raise exception 'Only an admin can see all invite links' using errcode = '42501';
  end if;
  return query
    select i.id, i.code, c.email, i.label, i.channel, i.created_by,
           case when a.user_id is null then 'Setup' else a.first_name || ' ' || a.last_name end,
           i.created_at, i.sent_at, i.opened_at, i.used_at, i.used_by, i.revoked_at, i.expires_at,
           horsegpt.invite_status(i.code)
    from horsegpt.invite_links i
    left join horsegpt_lockbox.invite_contacts c on c.invite_id = i.id
    left join horsegpt.accounts a on a.user_id = i.created_by
    left join horsegpt.accounts j on j.user_id = i.used_by
    where v_q is null
       or position(v_q in lower(coalesce(c.email, ''))) > 0
       or position(v_q in lower(coalesce(i.label, ''))) > 0
       or position(v_q in lower(i.code)) > 0
       or position(v_q in lower(coalesce(a.first_name || ' ' || a.last_name, ''))) > 0
       or position(v_q in lower(coalesce(j.first_name || ' ' || j.last_name, ''))) > 0
       or ltrim(v_q, '#') = a.member_no::text
       or ltrim(v_q, '#') = j.member_no::text
    order by i.created_at desc limit 5000;
end $$;

-- Everyone a member brought in, any depth (members: their own tree; admins: anyone's). For the admin chain view.
create or replace function horsegpt.invite_downline(p_user uuid default null, p_max_depth int default 10)
returns table (depth int, user_id uuid, member_no bigint, display_name text, invited_by uuid, joined_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare v_user uuid := coalesce(p_user, (select auth.uid()));
begin
  if not horsegpt.is_member() or (v_user <> (select auth.uid()) and not horsegpt.is_admin()) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return query
    with recursive down as (
      select a.user_id, 1 as d from horsegpt.accounts a where a.invited_by = v_user
      union all
      select a.user_id, down.d + 1 from horsegpt.accounts a join down on a.invited_by = down.user_id
      where down.d < greatest(1, least(coalesce(p_max_depth, 10), 50)))
    select down.d, a.user_id, a.member_no, a.first_name || ' ' || left(a.last_name, 1) || '.', a.invited_by, a.created_at
    from down join horsegpt.accounts a on a.user_id = down.user_id
    order by down.d, a.created_at limit 10000;
end $$;

-- ---------------------------------------------------------------------------
-- Sign-up gate (replaces the wave 1 body). Invite rules are unchanged: a valid, unused, unexpired, not turned-off
-- invite tied to this exact email is required. Age rule changes (PRO-22): 18+ or a birth date for 13 to 17;
-- under 13 is refused here (a parent adds them instead). New: team invites join the team; a parent's release
-- invite moves the child's rider page to the new account; the new member follows their inviter (pick).
-- ---------------------------------------------------------------------------
create or replace function horsegpt.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_code text := v_meta ->> 'invite_code';
  v_inv horsegpt.invite_links%rowtype;
  v_adult boolean := coalesce((v_meta ->> 'is_18_plus')::boolean, false);
  v_birth date;
  v_adult_on date;
  v_link uuid;
  v_child horsegpt_lockbox.child_riders%rowtype;
begin
  if v_code is null or v_code = '' then
    raise exception 'HG_INVITE_REQUIRED: HorseGPT is invite-only' using errcode = 'P0001';
  end if;
  select * into v_inv from horsegpt.invite_links i where i.code = v_code for update;
  if not found or v_inv.revoked_at is not null or v_inv.used_at is not null or v_inv.expires_at < now() then
    raise exception 'HG_INVITE_INVALID: this invite link is used, expired or turned off' using errcode = 'P0001';
  end if;
  if v_inv.invitee_email_hash <> horsegpt.email_hash(coalesce(new.email, '')) then
    raise exception 'HG_INVITE_EMAIL: this invite is for a different email address' using errcode = 'P0001';
  end if;
  if not v_adult then
    begin
      v_birth := (v_meta ->> 'birth_date')::date;
    exception when others then
      v_birth := null;
    end;
    -- No age answer is required (Kinnon: riders under 18 use HorseGPT; the sign-up screen asks no age).
    -- Only a birth date that is given is checked: a future date is refused, under 13 goes through a parent.
    if v_birth is not null and v_birth > current_date then
      raise exception 'HG_AGE_CHECK: that birth date is in the future' using errcode = 'P0001';
    end if;
    if v_birth > current_date - interval '13 years' then
      raise exception 'HG_UNDER_13: riders under 13 join through a parent''s account' using errcode = 'P0001';
    end if;
    if v_birth > current_date - interval '18 years' then
      v_adult_on := (v_birth + interval '18 years')::date;
    end if;
  end if;
  insert into horsegpt.accounts (user_id, first_name, last_name, residence_state, is_18_plus, adult_on, invited_by, invite_id)
  values (new.id, btrim(v_meta ->> 'first_name'), btrim(v_meta ->> 'last_name'),
          nullif(upper(v_meta ->> 'residence_state'), ''),
          case when v_adult then true when v_birth is null then null else v_adult_on is null end,
          v_adult_on, v_inv.created_by, v_inv.id);
  update horsegpt.invite_links set used_by = new.id, used_at = now() where id = v_inv.id;
  insert into horsegpt_lockbox.links (user_id) values (new.id) returning link_id into v_link;

  -- team invite: join the page's team
  if v_inv.team_profile_id is not null and v_inv.team_role is not null then
    insert into horsegpt.org_members (profile_id, user_id, role, status, added_by)
    values (v_inv.team_profile_id, new.id, v_inv.team_role, 'active', v_inv.created_by)
    on conflict (profile_id, user_id) do nothing;
  end if;

  -- a parent's release invite: the child's rider page and history move to this account; the tie stays, dated
  select * into v_child from horsegpt_lockbox.child_riders c where c.release_invite_id = v_inv.id and c.moved_at is null;
  if found then
    perform set_config('horsegpt.allow_page_admin', 'on', true);
    perform set_config('horsegpt.change_reason', 'child rider moved to own account', true);
    update horsegpt.profiles set owner_id = new.id, photo_path = null,
           is_minor = (v_adult_on is not null), name = case when v_adult_on is null
             then left(v_child.first_name || ' ' || v_child.last_name, 120) else name end
     where id = v_child.profile_id;
    perform set_config('horsegpt.change_reason', '', true);
    perform set_config('horsegpt.allow_page_admin', 'off', true);
    update horsegpt_lockbox.child_riders set moved_to_user = new.id, moved_at = now() where id = v_child.id;
    update horsegpt_lockbox.guardian_links set ended_at = now(), end_reason = 'moved_to_own_account'
     where child_id = v_child.id and ended_at is null;
    if v_adult_on is not null then
      insert into horsegpt_lockbox.guardian_links (guardian_link, minor_link, approved_at)
      values (v_child.guardian_link, v_link, now());
    end if;
  end if;

  -- pick: the new member starts out following their inviter (they can unfollow)
  if v_inv.created_by is not null then
    insert into horsegpt.follows (follower, target_kind, target_id, source)
    values (new.id, 'member', v_inv.created_by, 'inviter') on conflict do nothing;
    perform horsegpt.notify(v_inv.created_by, 'invites', 'invite_joined', 'Someone you invited joined HorseGPT',
                            null, '/members/' || (select member_no from horsegpt.accounts where user_id = new.id),
                            new.id, 'member', new.id);
  end if;
  return new;
end $$;

-- ===========================================================================
-- 6. EVENTS FOR THE COMMISSION SYSTEM (INV-22/23). Append-only. Admins and the server read; nobody edits.
--    HorseGPT only records and sends these; payouts live in the separate commission system (Yalls Cash).
-- ===========================================================================
create table horsegpt.outbound_events (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity unique,
  kind text not null check (kind in ('invite_sent', 'invite_opened', 'account_made', 'inviter_corrected',
                                     'sale', 'refund', 'chargeback')),
  dedupe_key text not null unique check (char_length(dedupe_key) between 3 and 200),
  payload jsonb not null,
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  tries int not null default 0 check (tries >= 0),
  next_try_at timestamptz not null default now(),
  sent_at timestamptz,
  delivered_at timestamptz,
  last_error text check (last_error is null or char_length(last_error) <= 1000)
);
create index outbound_events_due_idx on horsegpt.outbound_events (next_try_at) where delivered_at is null;
create index outbound_events_kind_idx on horsegpt.outbound_events (kind, created_at desc);
alter table horsegpt.outbound_events enable row level security;
alter table horsegpt.outbound_events force row level security;
create policy outbound_events_admin_select on horsegpt.outbound_events for select to authenticated
  using (horsegpt.is_admin());

-- Append-only: no deletes; only the delivery columns may change.
create or replace function horsegpt.guard_outbound_events()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Events are append-only' using errcode = '42501';
  end if;
  if new.id is distinct from old.id or new.seq is distinct from old.seq or new.kind is distinct from old.kind
     or new.dedupe_key is distinct from old.dedupe_key or new.payload is distinct from old.payload
     or new.occurred_at is distinct from old.occurred_at or new.created_at is distinct from old.created_at then
    raise exception 'Events are append-only' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger outbound_events_guard before update or delete on horsegpt.outbound_events
  for each row execute function horsegpt.guard_outbound_events();
create trigger outbound_events_no_truncate before truncate on horsegpt.outbound_events
  for each statement execute function horsegpt.guard_outbound_events();

create or replace function horsegpt.emit_event(p_kind text, p_dedupe text, p_payload jsonb, p_occurred timestamptz default now())
returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin
  insert into horsegpt.outbound_events (kind, dedupe_key, payload, occurred_at)
  values (p_kind, p_dedupe, p_payload, coalesce(p_occurred, now()))
  on conflict (dedupe_key) do nothing;
  return found;
end $$;

create or replace function horsegpt.member_no_of(p_user uuid)
returns bigint language sql stable security definer set search_path = '' as $$
  select a.member_no from horsegpt.accounts a where a.user_id = p_user;
$$;

create or replace function horsegpt.emit_invite_events()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.sent_at is not null and old.sent_at is null then
    perform horsegpt.emit_event('invite_sent', 'invite_sent:' || new.id,
      jsonb_build_object('invite_id', new.id, 'inviter_member_no', horsegpt.member_no_of(new.created_by),
                         'channel', new.channel), new.sent_at);
  end if;
  if new.opened_at is not null and old.opened_at is null then
    perform horsegpt.emit_event('invite_opened', 'invite_opened:' || new.id,
      jsonb_build_object('invite_id', new.id, 'inviter_member_no', horsegpt.member_no_of(new.created_by)), new.opened_at);
  end if;
  return null;
end $$;
create trigger invite_links_emit after update on horsegpt.invite_links
  for each row execute function horsegpt.emit_invite_events();

create or replace function horsegpt.emit_account_made()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform horsegpt.emit_event('account_made', 'account_made:' || new.user_id,
    jsonb_build_object('member_no', new.member_no, 'inviter_member_no', horsegpt.member_no_of(new.invited_by),
                       'invite_id', new.invite_id), new.created_at);
  return null;
end $$;
create trigger accounts_emit_made after insert on horsegpt.accounts
  for each row execute function horsegpt.emit_account_made();

create or replace function horsegpt.emit_inviter_corrected()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform horsegpt.emit_event('inviter_corrected', 'inviter_corrected:' || new.id,
    jsonb_build_object('member_no', horsegpt.member_no_of(new.user_id),
                       'old_inviter_member_no', horsegpt.member_no_of(new.old_inviter),
                       'new_inviter_member_no', horsegpt.member_no_of(new.new_inviter)), new.corrected_at);
  return null;
end $$;
create trigger inviter_corrections_emit after insert on horsegpt.inviter_corrections
  for each row execute function horsegpt.emit_inviter_corrected();

-- Billing (other area) calls this from its Stripe webhook handler with the Stripe event id: a repeat of the same
-- webhook writes nothing. Amounts in cents; member numbers only, never card data or emails.
create or replace function horsegpt.service_emit_billing_event(p_kind text, p_external_id text, p_user uuid,
  p_amount_cents bigint, p_currency text default 'usd', p_occurred timestamptz default now(), p_extra jsonb default '{}'::jsonb)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin
  if p_kind not in ('sale', 'refund', 'chargeback') then raise exception 'Unknown billing event' using errcode = '22023'; end if;
  if char_length(coalesce(p_external_id, '')) < 3 then raise exception 'External id required' using errcode = '22023'; end if;
  return horsegpt.emit_event(p_kind, p_kind || ':' || p_external_id,
    jsonb_build_object('external_id', p_external_id, 'member_no', horsegpt.member_no_of(p_user),
                       'amount_cents', p_amount_cents, 'currency', lower(coalesce(p_currency, 'usd')))
      || coalesce(p_extra, '{}'::jsonb) - 'card' - 'email',
    p_occurred);
end $$;

-- Sender (edge function commission-events): take a batch that is due, then report each result.
create or replace function horsegpt.service_outbound_batch(p_limit int default 50)
returns table (id uuid, seq bigint, kind text, payload jsonb, occurred_at timestamptz, tries int)
language plpgsql volatile security definer set search_path = '' as $$
begin
  return query
    with due as (
      select e.id from horsegpt.outbound_events e
      where e.delivered_at is null and e.next_try_at <= now() and e.tries < 20
      order by e.seq limit greatest(1, least(coalesce(p_limit, 50), 500)) for update skip locked)
    update horsegpt.outbound_events e
       set tries = e.tries + 1, sent_at = now(),
           next_try_at = now() + make_interval(mins => least(1440, (power(2, least(e.tries, 11)))::int))
     from due where e.id = due.id
    returning e.id, e.seq, e.kind, e.payload, e.occurred_at, e.tries;
end $$;

create or replace function horsegpt.service_outbound_result(p_id uuid, p_ok boolean, p_error text default null)
returns void language sql volatile security definer set search_path = '' as $$
  update horsegpt.outbound_events
     set delivered_at = case when p_ok then now() else delivered_at end,
         last_error = case when p_ok then null else left(p_error, 1000) end
   where id = p_id and delivered_at is null;
$$;

-- ===========================================================================
-- 7. NOTIFICATIONS (SOC-22, PRO-49)
-- ===========================================================================
create table horsegpt.notification_prefs (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category text not null check (category in ('messages', 'follows', 'mentions', 'comments', 'reactions',
    'results_alerts', 'invites', 'invite_reminders', 'reminders', 'safety', 'account')),
  in_app boolean not null,
  email boolean not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, category),
  constraint notification_prefs_safety_in_app check (category <> 'safety' or in_app)
);
alter table horsegpt.notification_prefs enable row level security;
alter table horsegpt.notification_prefs force row level security;
create policy notification_prefs_select on horsegpt.notification_prefs for select to authenticated using (user_id = (select auth.uid()));
create policy notification_prefs_insert on horsegpt.notification_prefs for insert to authenticated
  with check (user_id = (select auth.uid()) and horsegpt.is_member());
create policy notification_prefs_update on horsegpt.notification_prefs for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create trigger notification_prefs_touch before update on horsegpt.notification_prefs
  for each row execute function horsegpt.touch_updated_at();

-- Defaults when the member has not chosen (pick): in-app on for everything except invite reminders (opt-in);
-- email on for messages, safety and account only.
create or replace function horsegpt.notification_pref(p_user uuid, p_category text)
returns table (in_app boolean, email boolean)
language sql stable security definer set search_path = '' as $$
  select coalesce(np.in_app, p_category <> 'invite_reminders'),
         coalesce(np.email, p_category in ('messages', 'safety', 'account'))
  from (select 1) one
  left join horsegpt.notification_prefs np on np.user_id = p_user and np.category = p_category;
$$;

create or replace function horsegpt.my_notification_prefs()
returns table (category text, in_app boolean, email boolean)
language sql stable security definer set search_path = '' as $$
  select c, p.in_app, p.email
  from unnest(array['messages', 'follows', 'mentions', 'comments', 'reactions', 'results_alerts', 'invites',
                    'invite_reminders', 'reminders', 'safety', 'account']) c,
       lateral horsegpt.notification_pref((select auth.uid()), c) p
  where horsegpt.is_member();
$$;

create table horsegpt.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  category text not null,
  kind text not null check (kind ~ '^[a-z0-9_]{2,40}$'),
  title text not null check (char_length(title) <= 200),
  body text check (body is null or char_length(body) <= 1000),
  link text check (link is null or (link ~ '^/' and char_length(link) <= 300)),
  actor uuid references auth.users (id) on delete set null,
  ref_kind text,
  ref_id uuid,
  show_in_app boolean not null default true,
  email_state text not null default 'none' check (email_state in ('none', 'pending', 'sent', 'failed')),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index notifications_user_idx on horsegpt.notifications (user_id, created_at desc);
create index notifications_actor_idx on horsegpt.notifications (actor);
create index notifications_email_idx on horsegpt.notifications (created_at) where email_state = 'pending';
alter table horsegpt.notifications enable row level security;
alter table horsegpt.notifications force row level security;
create policy notifications_select on horsegpt.notifications for select to authenticated
  using (user_id = (select auth.uid()) and show_in_app);
create policy notifications_update on horsegpt.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy notifications_delete on horsegpt.notifications for delete to authenticated
  using (user_id = (select auth.uid()));

-- Internal: write one notification, honouring the member's settings, blocks and mutes.
create or replace function horsegpt.notify(p_user uuid, p_category text, p_kind text, p_title text, p_body text default null,
  p_link text default null, p_actor uuid default null, p_ref_kind text default null, p_ref_id uuid default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_in boolean; v_em boolean; v_id uuid;
begin
  if p_user is null or not horsegpt.account_active(p_user) or p_user = p_actor then return null; end if;
  if p_actor is not null and p_category <> 'safety' and (
       exists (select 1 from horsegpt.blocks b where b.blocker = p_user and b.blocked = p_actor)
       or exists (select 1 from horsegpt.mutes m where m.muter = p_user and m.target_kind = 'member' and m.target_id = p_actor)) then
    return null;
  end if;
  select np.in_app, np.email into v_in, v_em from horsegpt.notification_pref(p_user, p_category) np;
  if not v_in and not v_em then return null; end if;
  insert into horsegpt.notifications (user_id, category, kind, title, body, link, actor, ref_kind, ref_id, show_in_app, email_state)
  values (p_user, p_category, p_kind, left(p_title, 200), left(p_body, 1000), p_link, p_actor, p_ref_kind, p_ref_id,
          v_in, case when v_em then 'pending' else 'none' end)
  returning id into v_id;
  return v_id;
end $$;

create or replace function horsegpt.notifications_mark_read(p_ids uuid[] default null)
returns int language plpgsql volatile security definer set search_path = '' as $$
declare v_n int;
begin
  update horsegpt.notifications set read_at = now()
  where user_id = (select auth.uid()) and read_at is null and (p_ids is null or id = any (p_ids));
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- Server (results area, other areas): alert everyone following a rider, horse, page or event who asked for alerts.
create or replace function horsegpt.service_notify_followers(p_target_kind text, p_target_id uuid, p_title text,
  p_link text default null, p_body text default null)
returns int language plpgsql volatile security definer set search_path = '' as $$
declare v_n int := 0; r record;
begin
  for r in select f.follower from horsegpt.follows f
           where f.target_kind = p_target_kind and f.target_id = p_target_id and f.alerts loop
    if horsegpt.notify(r.follower, 'results_alerts', 'follow_alert', p_title, p_body, p_link, null, p_target_kind, p_target_id) is not null then
      v_n := v_n + 1;
    end if;
  end loop;
  return v_n;
end $$;

-- Server: emails waiting to be sent (an email sender marks them).
create or replace function horsegpt.service_pending_emails(p_limit int default 100)
returns table (id uuid, email text, title text, body text, link text, category text)
language sql volatile security definer set search_path = '' as $$
  with picked as (
    select n.id from horsegpt.notifications n where n.email_state = 'pending'
    order by n.created_at limit greatest(1, least(coalesce(p_limit, 100), 1000)) for update skip locked)
  update horsegpt.notifications n set email_state = 'sent' from picked where n.id = picked.id
  returning n.id, (select u.email from auth.users u where u.id = n.user_id), n.title, n.body, n.link, n.category;
$$;

-- follow notifications
create or replace function horsegpt.on_follow()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_limit int := 200;
begin
  if new.source = 'manual' and not horsegpt.is_admin() and (
       select count(*) from horsegpt.follows f where f.follower = new.follower and f.source = 'manual'
         and f.created_at > now() - interval '1 day') >= v_limit then
    raise exception 'HG_RATE_LIMIT: % follows a day; try again tomorrow', v_limit using errcode = '54000';
  end if;
  if new.target_kind = 'member' and not new.is_private and new.source = 'manual' then
    perform horsegpt.notify(new.target_id, 'follows', 'new_follower', 'You have a new follower', null,
                            '/members/' || horsegpt.member_no_of(new.follower), new.follower, 'member', new.follower);
  end if;
  return new;
end $$;
create trigger follows_on_insert before insert on horsegpt.follows
  for each row execute function horsegpt.on_follow();

-- ===========================================================================
-- 8. POSTS, COMMENTS, REACTIONS, FEED (SOC-08..10)
-- ===========================================================================
create table horsegpt.posts (
  id uuid primary key default gen_random_uuid(),
  author uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body text check (body is null or char_length(body) <= 5000),
  media text[] not null default '{}' check (cardinality(media) <= 10),
  audience text not null default 'everyone' check (audience in ('everyone', 'followers', 'team')),
  team_profile_id uuid references horsegpt.profiles (id) on delete cascade,
  share_kind text check (share_kind is null or share_kind in ('chat_answer', 'profile', 'animal', 'result', 'event', 'listing')),
  share_ref uuid,
  share_snapshot jsonb check (share_snapshot is null or pg_column_size(share_snapshot) <= 20000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  hidden_at timestamptz,
  hidden_by uuid references auth.users (id) on delete set null,
  constraint posts_team_needs_page check ((audience = 'team') = (team_profile_id is not null)),
  constraint posts_not_empty check (coalesce(char_length(btrim(body)), 0) > 0 or cardinality(media) > 0 or share_kind is not null)
);
create index posts_author_created_idx on horsegpt.posts (author, created_at desc);
create index posts_created_idx on horsegpt.posts (created_at desc);
create index posts_team_idx on horsegpt.posts (team_profile_id);
create index posts_hidden_by_idx on horsegpt.posts (hidden_by);
create trigger posts_touch before update on horsegpt.posts for each row execute function horsegpt.touch_updated_at();

create table horsegpt.post_tags (
  post_id uuid not null references horsegpt.posts (id) on delete cascade,
  tag_kind text not null check (tag_kind in ('member', 'profile', 'animal')),
  tag_id uuid not null,
  primary key (post_id, tag_kind, tag_id)
);
create index post_tags_target_idx on horsegpt.post_tags (tag_kind, tag_id);

create table horsegpt.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references horsegpt.posts (id) on delete cascade,
  author uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  hidden_at timestamptz,
  hidden_by uuid references auth.users (id) on delete set null
);
create index post_comments_post_idx on horsegpt.post_comments (post_id, created_at);
create index post_comments_author_idx on horsegpt.post_comments (author, created_at desc);
create index post_comments_hidden_by_idx on horsegpt.post_comments (hidden_by);

create table horsegpt.post_reactions (
  post_id uuid not null references horsegpt.posts (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null default 'like' check (kind in ('like', 'love', 'congrats')),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index post_reactions_user_idx on horsegpt.post_reactions (user_id);

alter table horsegpt.posts enable row level security;
alter table horsegpt.posts force row level security;
alter table horsegpt.post_tags enable row level security;
alter table horsegpt.post_tags force row level security;
alter table horsegpt.post_comments enable row level security;
alter table horsegpt.post_comments force row level security;
alter table horsegpt.post_reactions enable row level security;
alter table horsegpt.post_reactions force row level security;

-- Can the signed-in member see a post with these columns? (owner always; admins always; otherwise not hidden,
-- author active, no block either way, and the audience rule)
create or replace function horsegpt.post_visible(p_author uuid, p_audience text, p_team uuid, p_hidden timestamptz)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_author = (select auth.uid())
      or (horsegpt.is_member() and (
            horsegpt.is_admin()
            or (p_hidden is null and horsegpt.account_active(p_author) and not horsegpt.blocked_either(p_author)
                and case p_audience
                      when 'everyone' then true
                      when 'followers' then horsegpt.follows_member((select auth.uid()), p_author)
                      else horsegpt.is_team_member(p_team) end)));
$$;

create or replace function horsegpt.can_see_post(p_post uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.posts p where p.id = p_post
                 and horsegpt.post_visible(p.author, p.audience, p.team_profile_id, p.hidden_at));
$$;

create or replace function horsegpt.post_author(p_post uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select p.author from horsegpt.posts p where p.id = p_post;
$$;

create policy posts_select on horsegpt.posts for select to authenticated
  using (horsegpt.post_visible(author, audience, team_profile_id, hidden_at));
create policy posts_insert on horsegpt.posts for insert to authenticated
  with check (author = (select auth.uid()) and horsegpt.is_member()
              and (audience <> 'team' or horsegpt.is_team_member(team_profile_id))
              and not exists (select 1 from unnest(media) m where m not like (select auth.uid())::text || '/%'));
create policy posts_update on horsegpt.posts for update to authenticated
  using (author = (select auth.uid()))
  with check (author = (select auth.uid())
              and (audience <> 'team' or horsegpt.is_team_member(team_profile_id))
              and not exists (select 1 from unnest(media) m where m not like (select auth.uid())::text || '/%'));
create policy posts_delete on horsegpt.posts for delete to authenticated using (author = (select auth.uid()));

create policy post_tags_select on horsegpt.post_tags for select to authenticated using (horsegpt.can_see_post(post_id));
create policy post_tags_insert on horsegpt.post_tags for insert to authenticated
  with check (horsegpt.post_author(post_id) = (select auth.uid())
              and case tag_kind
                when 'member' then horsegpt.account_active(tag_id) and not horsegpt.blocked_either(tag_id)
                                   and (not horsegpt.is_minor_account(tag_id) or horsegpt.is_connected((select auth.uid()), tag_id))
                when 'profile' then exists (select 1 from horsegpt.profiles p where p.id = tag_id)
                else exists (select 1 from horsegpt.animals an where an.id = tag_id) end);
create policy post_tags_delete on horsegpt.post_tags for delete to authenticated
  using (horsegpt.post_author(post_id) = (select auth.uid()) or (tag_kind = 'member' and tag_id = (select auth.uid())));

create policy post_comments_select on horsegpt.post_comments for select to authenticated
  using (author = (select auth.uid())
         or (horsegpt.can_see_post(post_id)
             and ((hidden_at is null and horsegpt.account_active(author) and not horsegpt.blocked_by_me(author))
                  or horsegpt.is_admin())));
create policy post_comments_insert on horsegpt.post_comments for insert to authenticated
  with check (author = (select auth.uid()) and horsegpt.is_member() and horsegpt.can_see_post(post_id)
              and not horsegpt.blocked_either(horsegpt.post_author(post_id)));
create policy post_comments_delete on horsegpt.post_comments for delete to authenticated
  using (author = (select auth.uid()) or horsegpt.post_author(post_id) = (select auth.uid()));

create policy post_reactions_select on horsegpt.post_reactions for select to authenticated
  using (user_id = (select auth.uid()) or (horsegpt.can_see_post(post_id) and not horsegpt.blocked_by_me(user_id)));
create policy post_reactions_insert on horsegpt.post_reactions for insert to authenticated
  with check (user_id = (select auth.uid()) and horsegpt.is_member() and horsegpt.can_see_post(post_id)
              and not horsegpt.blocked_either(horsegpt.post_author(post_id)));
create policy post_reactions_update on horsegpt.post_reactions for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy post_reactions_delete on horsegpt.post_reactions for delete to authenticated using (user_id = (select auth.uid()));

-- hidden fields only through the admin report function; daily limits: 30 posts, 100 comments (picks).
create or replace function horsegpt.guard_social_rows()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_limit int; v_count int;
begin
  if tg_op = 'INSERT' then
    if new.hidden_at is not null or new.hidden_by is not null then
      raise exception 'That field cannot be set' using errcode = '42501';
    end if;
    if not horsegpt.is_admin() then
      if tg_table_name = 'posts' then
        v_limit := 30;
        select count(*) into v_count from horsegpt.posts p where p.author = new.author and p.created_at > now() - interval '1 day';
      else
        v_limit := 100;
        select count(*) into v_count from horsegpt.post_comments c where c.author = new.author and c.created_at > now() - interval '1 day';
      end if;
      if v_count >= v_limit then
        raise exception 'HG_RATE_LIMIT: % a day; try again tomorrow', v_limit using errcode = '54000';
      end if;
    end if;
  elsif (new.hidden_at is distinct from old.hidden_at or new.hidden_by is distinct from old.hidden_by)
        and coalesce(current_setting('horsegpt.allow_hide', true), 'off') <> 'on' then
    raise exception 'Only an admin can hide or show this' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger posts_guard before insert or update on horsegpt.posts
  for each row execute function horsegpt.guard_social_rows();
create trigger post_comments_guard before insert or update on horsegpt.post_comments
  for each row execute function horsegpt.guard_social_rows();

create or replace function horsegpt.on_social_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'post_comments' then
    perform horsegpt.notify(horsegpt.post_author(new.post_id), 'comments', 'new_comment', 'New comment on your post',
                            left(new.body, 140), '/posts/' || new.post_id, new.author, 'post', new.post_id);
  elsif tg_table_name = 'post_reactions' then
    perform horsegpt.notify(horsegpt.post_author(new.post_id), 'reactions', 'new_reaction', 'Someone reacted to your post',
                            null, '/posts/' || new.post_id, new.user_id, 'post', new.post_id);
  elsif tg_table_name = 'post_tags' and new.tag_kind = 'member' then
    perform horsegpt.notify(new.tag_id, 'mentions', 'mentioned', 'You were tagged in a post', null,
                            '/posts/' || new.post_id, horsegpt.post_author(new.post_id), 'post', new.post_id);
  end if;
  return null;
end $$;
create trigger post_comments_notify after insert on horsegpt.post_comments for each row execute function horsegpt.on_social_insert();
create trigger post_reactions_notify after insert on horsegpt.post_reactions for each row execute function horsegpt.on_social_insert();
create trigger post_tags_notify after insert on horsegpt.post_tags for each row execute function horsegpt.on_social_insert();

-- The feed: posts by members you follow, posts tagging pages or horses you follow, your teams' posts and your own,
-- newest first, minus muted members and pages. Runs with your own read rules.
create or replace function horsegpt.my_feed(p_before timestamptz default null, p_limit int default 20)
returns table (id uuid, author uuid, author_name text, body text, media text[], audience text, team_profile_id uuid,
               share_kind text, share_ref uuid, share_snapshot jsonb, created_at timestamptz,
               comments int, reactions int, my_reaction text, hidden boolean)
language sql stable set search_path = '' as $$
  select p.id, p.author, horsegpt.display_name(p.author), p.body, p.media, p.audience, p.team_profile_id,
         p.share_kind, p.share_ref, p.share_snapshot, p.created_at,
         (select count(*)::int from horsegpt.post_comments c where c.post_id = p.id),
         (select count(*)::int from horsegpt.post_reactions r where r.post_id = p.id),
         (select r.kind from horsegpt.post_reactions r where r.post_id = p.id and r.user_id = (select auth.uid())),
         p.hidden_at is not null
  from horsegpt.posts p
  where p.created_at < coalesce(p_before, 'infinity'::timestamptz)
    and (p.author = (select auth.uid())
         or exists (select 1 from horsegpt.follows f where f.follower = (select auth.uid())
                    and f.target_kind = 'member' and f.target_id = p.author)
         or exists (select 1 from horsegpt.post_tags t join horsegpt.follows f
                      on f.follower = (select auth.uid()) and f.target_kind = t.tag_kind and f.target_id = t.tag_id
                    where t.post_id = p.id and t.tag_kind in ('profile', 'animal'))
         or (p.audience = 'team' and horsegpt.is_team_member(p.team_profile_id)))
    and not exists (select 1 from horsegpt.mutes m where m.muter = (select auth.uid())
                    and m.target_kind = 'member' and m.target_id = p.author)
    and not exists (select 1 from horsegpt.post_tags t join horsegpt.mutes m
                      on m.muter = (select auth.uid()) and m.target_kind = 'profile' and m.target_id = t.tag_id
                    where t.post_id = p.id and t.tag_kind = 'profile')
  order by p.created_at desc
  limit greatest(1, least(coalesce(p_limit, 20), 100));
$$;

-- ===========================================================================
-- 9. CONNECTIONS AND SUGGESTED FOLLOWS (SOC-03/04)
-- ===========================================================================
-- Why am I connected to other members? (inviter, invited, mutual follow, same team, follow the same event page,
-- same association from setup answers)
create or replace function horsegpt.my_connections(p_limit int default 200)
returns table (user_id uuid, display_name text, reason text, record_id uuid)
language sql stable security definer set search_path = '' as $$
  with me as (select (select auth.uid()) as id),
  raw as (
    select a.invited_by as uid, 'invited_you'::text as reason, a.invite_id as rec
      from horsegpt.accounts a, me where a.user_id = me.id and a.invited_by is not null
    union all
    select a.user_id, 'you_invited', a.invite_id from horsegpt.accounts a, me where a.invited_by = me.id
    union all
    select f.target_id, 'follow_each_other', null::uuid from horsegpt.follows f, me
      where f.follower = me.id and f.target_kind = 'member' and horsegpt.follows_member(f.target_id, me.id)
    union all
    select x.uid, 'same_team', x.pid from (
      select m.user_id as uid, m.profile_id as pid from horsegpt.org_members m
        where m.status = 'active' and horsegpt.is_team_member(m.profile_id)
      union select p.owner_id, p.id from horsegpt.profiles p, horsegpt.org_members m, me
        where m.profile_id = p.id and m.user_id = me.id and m.status = 'active') x
    union all
    select f2.follower, 'same_event', f1.target_id
      from horsegpt.follows f1 join horsegpt.profiles p on p.id = f1.target_id and p.kind::text = 'event'
      join horsegpt.follows f2 on f2.target_kind = 'profile' and f2.target_id = f1.target_id and not f2.is_private, me
      where f1.follower = me.id and f1.target_kind = 'profile'
    union all
    select s2.user_id, 'same_association', null::uuid
      from horsegpt.setup_answers s1 join horsegpt.setup_answers s2
        on s2.question_id = 'R3' and s1.question_id = 'R3' and s2.user_id <> s1.user_id
       and s2.answer is not null and s1.answer is not null
       and exists (select 1 from jsonb_array_elements_text(case jsonb_typeof(s1.answer) when 'array' then s1.answer else '[]'::jsonb end) x1
                   join jsonb_array_elements_text(case jsonb_typeof(s2.answer) when 'array' then s2.answer else '[]'::jsonb end) x2
                     on x1 = x2 where x1 not in ('Local jackpots', 'None yet', 'Other')), me
      where s1.user_id = me.id)
  select distinct on (r.uid, r.reason) r.uid, horsegpt.display_name(r.uid), r.reason, r.rec
  from raw r, me
  where r.uid is not null and r.uid <> me.id and horsegpt.is_member() and horsegpt.account_active(r.uid)
    and not horsegpt.blocked_either(r.uid)
    and (not horsegpt.is_minor_account(r.uid) or r.reason in ('invited_you', 'you_invited', 'follow_each_other', 'same_team'))
  order by r.uid, r.reason
  limit greatest(1, least(coalesce(p_limit, 200), 1000));
$$;

-- Day-one follows (pick: up to 20 people and 10 business pages, from connections and the inviter's follows).
-- Adds them as removable 'day_one' follows and returns how many were added.
create or replace function horsegpt.apply_day_one_follows()
returns int language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_n int := 0; v_k int;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  insert into horsegpt.follows (follower, target_kind, target_id, source)
  select v_me, 'member', c.user_id, 'day_one'
  from (select distinct mc.user_id from horsegpt.my_connections(200) mc where not horsegpt.is_minor_account(mc.user_id) limit 20) c
  on conflict do nothing;
  get diagnostics v_k = row_count; v_n := v_n + v_k;
  insert into horsegpt.follows (follower, target_kind, target_id, source)
  select v_me, 'profile', p.id, 'day_one'
  from horsegpt.accounts me
  join horsegpt.follows f on f.follower = me.invited_by and f.target_kind = 'profile' and not f.is_private
  join horsegpt.profiles p on p.id = f.target_id and p.kind::text in ('business', 'farm', 'producer', 'organization')
       and p.visibility = 'members' and p.hidden_at is null and not p.is_minor
  where me.user_id = v_me and not horsegpt.blocked_either(p.owner_id)
  limit 10
  on conflict do nothing;
  get diagnostics v_k = row_count; v_n := v_n + v_k;
  return v_n;
end $$;

-- ===========================================================================
-- 10. DIRECT MESSAGES (SOC-06) - in the lockbox, reached only through the functions below
-- ===========================================================================
create table horsegpt_lockbox.dm_threads (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now()
);
create table horsegpt_lockbox.dm_members (
  thread_id uuid not null references horsegpt_lockbox.dm_threads (id) on delete cascade,
  link_id uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  last_read_at timestamptz,
  primary key (thread_id, link_id)
);
create index dm_members_link_idx on horsegpt_lockbox.dm_members (link_id);
create table horsegpt_lockbox.dm_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references horsegpt_lockbox.dm_threads (id) on delete cascade,
  sender_link uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  body text check (body is null or char_length(body) <= 5000),
  attachments jsonb not null default '[]'::jsonb check (jsonb_typeof(attachments) = 'array' and jsonb_array_length(attachments) <= 10),
  card jsonb check (card is null or pg_column_size(card) <= 4000),
  created_at timestamptz not null default now(),
  hidden_at timestamptz,
  hidden_by uuid references auth.users (id) on delete set null,
  constraint dm_messages_not_empty check (coalesce(char_length(btrim(body)), 0) > 0 or jsonb_array_length(attachments) > 0 or card is not null)
);
create index dm_messages_thread_idx on horsegpt_lockbox.dm_messages (thread_id, created_at desc);
create index dm_messages_sender_idx on horsegpt_lockbox.dm_messages (sender_link, created_at desc);
alter table horsegpt_lockbox.dm_threads enable row level security;
alter table horsegpt_lockbox.dm_threads force row level security;
alter table horsegpt_lockbox.dm_members enable row level security;
alter table horsegpt_lockbox.dm_members force row level security;
alter table horsegpt_lockbox.dm_messages enable row level security;
alter table horsegpt_lockbox.dm_messages force row level security;

create or replace function horsegpt.user_of_link(p_link uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select l.user_id from horsegpt_lockbox.links l where l.link_id = p_link;
$$;

-- Can the signed-in member message p_other? 'ok', or the reason not.
-- Youth rule (pick, from the PRD's open question 3): a member under 18 messages, and is messaged by, only people
-- they follow or share a farm or team with.
create or replace function horsegpt.dm_can_message(p_other uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when not horsegpt.is_member() then 'signed_out'
    when p_other = (select auth.uid()) then 'self'
    when not horsegpt.account_active(p_other) then 'unavailable'
    when horsegpt.blocked_either(p_other) then 'unavailable'
    when horsegpt.is_minor_account(p_other)
         and not (horsegpt.follows_member(p_other, (select auth.uid())) or horsegpt.share_team(p_other, (select auth.uid())))
      then 'youth_rule'
    when horsegpt.is_minor_account((select auth.uid()))
         and not (horsegpt.follows_member((select auth.uid()), p_other) or horsegpt.share_team(p_other, (select auth.uid())))
      then 'youth_rule'
    else 'ok' end;
$$;

-- The other member of a two-person thread (for the signed-in member).
create or replace function horsegpt.dm_other(p_thread uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select horsegpt.user_of_link(m.link_id) from horsegpt_lockbox.dm_members m
  where m.thread_id = p_thread and m.link_id <> horsegpt_lockbox.my_link()
    and exists (select 1 from horsegpt_lockbox.dm_members me where me.thread_id = p_thread and me.link_id = horsegpt_lockbox.my_link())
  limit 1;
$$;

create or replace function horsegpt.dm_open(p_user uuid)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := horsegpt_lockbox.my_link(); v_other uuid; v_t uuid; v_why text := horsegpt.dm_can_message(p_user);
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if v_why <> 'ok' then raise exception 'HG_DM_NOT_ALLOWED: %', v_why using errcode = '42501'; end if;
  select l.link_id into v_other from horsegpt_lockbox.links l where l.user_id = p_user;
  select a.thread_id into v_t from horsegpt_lockbox.dm_members a
    join horsegpt_lockbox.dm_members b on b.thread_id = a.thread_id and b.link_id = v_other
   where a.link_id = v_me limit 1;
  if v_t is null then
    insert into horsegpt_lockbox.dm_threads default values returning id into v_t;
    insert into horsegpt_lockbox.dm_members (thread_id, link_id) values (v_t, v_me), (v_t, v_other);
  end if;
  return v_t;
end $$;

-- Send a message. Attachments are {"path": "<thread id>/<your user id>/<file>", "kind": "photo|video|file"} in the
-- private dm-media bucket; card is a horse or page card {"kind": "animal|profile", "id": "..."}.
create or replace function horsegpt.dm_send(p_thread uuid, p_body text, p_attachments jsonb default '[]'::jsonb,
  p_card jsonb default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := horsegpt_lockbox.my_link(); v_uid uuid := (select auth.uid()); v_other uuid; v_id uuid; v_why text;
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not exists (select 1 from horsegpt_lockbox.dm_members m where m.thread_id = p_thread and m.link_id = v_me) then
    raise exception 'Thread not found' using errcode = '42501';
  end if;
  v_other := horsegpt.dm_other(p_thread);
  v_why := horsegpt.dm_can_message(v_other);
  if v_why <> 'ok' then raise exception 'HG_DM_NOT_ALLOWED: %', v_why using errcode = '42501'; end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt_lockbox.dm_messages d
       where d.sender_link = v_me and d.created_at > now() - interval '1 day') >= 100 then
    raise exception 'HG_RATE_LIMIT: 100 messages a day; try again tomorrow' using errcode = '54000';
  end if;
  if exists (select 1 from jsonb_array_elements(coalesce(p_attachments, '[]'::jsonb)) a
             where coalesce(a ->> 'path', '') not like p_thread::text || '/' || v_uid::text || '/%'
                or coalesce(a ->> 'kind', '') not in ('photo', 'video', 'file')) then
    raise exception 'HG_BAD_ATTACHMENT: upload the file to this conversation first' using errcode = '22023';
  end if;
  if p_card is not null and (p_card ->> 'kind' not in ('animal', 'profile') or (p_card ->> 'id') is null) then
    raise exception 'HG_BAD_CARD' using errcode = '22023';
  end if;
  insert into horsegpt_lockbox.dm_messages (thread_id, sender_link, body, attachments, card)
  values (p_thread, v_me, nullif(btrim(coalesce(p_body, '')), ''), coalesce(p_attachments, '[]'::jsonb), p_card)
  returning id into v_id;
  update horsegpt_lockbox.dm_threads set last_message_at = now() where id = p_thread;
  update horsegpt_lockbox.dm_members set last_read_at = now() where thread_id = p_thread and link_id = v_me;
  perform horsegpt.notify(v_other, 'messages', 'new_message', 'New message', null, '/messages/' || p_thread, v_uid, 'thread', p_thread);
  return v_id;
end $$;

create or replace function horsegpt.dm_threads()
returns table (thread_id uuid, other_user uuid, other_name text, last_message_at timestamptz, preview text, unread int)
language sql stable security definer set search_path = '' as $$
  select t.id, o.uid, horsegpt.display_name(o.uid), t.last_message_at,
         (select left(coalesce(d.body, '[attachment]'), 120) from horsegpt_lockbox.dm_messages d
          where d.thread_id = t.id and (d.hidden_at is null or d.sender_link = me.link_id) order by d.created_at desc limit 1),
         (select count(*)::int from horsegpt_lockbox.dm_messages d
          where d.thread_id = t.id and d.sender_link <> me.link_id and d.hidden_at is null
            and d.created_at > coalesce(me.last_read_at, '-infinity'::timestamptz))
  from horsegpt_lockbox.dm_members me
  join horsegpt_lockbox.dm_threads t on t.id = me.thread_id
  cross join lateral (select horsegpt.user_of_link(m.link_id) uid from horsegpt_lockbox.dm_members m
                      where m.thread_id = t.id and m.link_id <> me.link_id limit 1) o
  where me.link_id = horsegpt_lockbox.my_link() and not horsegpt.blocked_by_me(o.uid)
  order by t.last_message_at desc limit 200;
$$;

create or replace function horsegpt.dm_messages(p_thread uuid, p_before timestamptz default null, p_limit int default 50)
returns table (id uuid, mine boolean, body text, attachments jsonb, card jsonb, created_at timestamptz, hidden boolean)
language sql stable security definer set search_path = '' as $$
  select d.id, d.sender_link = horsegpt_lockbox.my_link(), d.body, d.attachments, d.card, d.created_at, d.hidden_at is not null
  from horsegpt_lockbox.dm_messages d
  where d.thread_id = p_thread
    and exists (select 1 from horsegpt_lockbox.dm_members m where m.thread_id = p_thread and m.link_id = horsegpt_lockbox.my_link())
    and not horsegpt.blocked_by_me(horsegpt.dm_other(p_thread))
    and (d.hidden_at is null or d.sender_link = horsegpt_lockbox.my_link())
    and d.created_at < coalesce(p_before, 'infinity'::timestamptz)
  order by d.created_at desc
  limit greatest(1, least(coalesce(p_limit, 50), 200));
$$;

create or replace function horsegpt.dm_mark_read(p_thread uuid)
returns void language sql volatile security definer set search_path = '' as $$
  update horsegpt_lockbox.dm_members set last_read_at = now()
  where thread_id = p_thread and link_id = horsegpt_lockbox.my_link();
$$;

create or replace function horsegpt.dm_delete_message(p_id uuid)
returns void language sql volatile security definer set search_path = '' as $$
  delete from horsegpt_lockbox.dm_messages where id = p_id and sender_link = horsegpt_lockbox.my_link();
$$;

-- Storage check for the dm-media bucket: is the signed-in member in the thread named by the first folder?
create or replace function horsegpt.dm_folder_ok(p_folder text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  return exists (select 1 from horsegpt_lockbox.dm_members m
                 where m.thread_id = p_folder::uuid and m.link_id = horsegpt_lockbox.my_link());
exception when others then
  return false;
end $$;

-- Storage check for the post-media bucket: is this file part of a post the signed-in member can see?
create or replace function horsegpt.post_media_ok(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.posts p where p_name = any (p.media)
                 and horsegpt.post_visible(p.author, p.audience, p.team_profile_id, p.hidden_at));
$$;

-- Admin: read one reported message (only messages that were reported).
create or replace function horsegpt.admin_reported_message(p_report uuid)
returns table (message_id uuid, sender uuid, sender_name text, body text, attachments jsonb, created_at timestamptz, hidden boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can read reported messages' using errcode = '42501'; end if;
  return query
    select d.id, horsegpt.user_of_link(d.sender_link), horsegpt.display_name(horsegpt.user_of_link(d.sender_link)),
           d.body, d.attachments, d.created_at, d.hidden_at is not null
    from horsegpt.reports r join horsegpt_lockbox.dm_messages d on d.id = r.target_id
    where r.id = p_report and r.target_kind = 'message';
end $$;

-- ===========================================================================
-- 11. PRIVATE NOTES (SOC-13) and CONTACT OPT-OUT (SOC-12)
-- ===========================================================================
create table horsegpt_lockbox.private_notes (
  link_id uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  about_kind text not null check (about_kind in ('member', 'profile', 'animal')),
  about_id uuid not null,
  note text not null check (char_length(note) between 1 and 4000),
  updated_at timestamptz not null default now(),
  primary key (link_id, about_kind, about_id)
);
alter table horsegpt_lockbox.private_notes enable row level security;
alter table horsegpt_lockbox.private_notes force row level security;

create or replace function horsegpt.note_set(p_kind text, p_id uuid, p_note text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_link uuid := horsegpt_lockbox.my_link();
begin
  if v_link is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if nullif(btrim(coalesce(p_note, '')), '') is null then
    delete from horsegpt_lockbox.private_notes where link_id = v_link and about_kind = p_kind and about_id = p_id;
  else
    insert into horsegpt_lockbox.private_notes (link_id, about_kind, about_id, note) values (v_link, p_kind, p_id, left(p_note, 4000))
    on conflict (link_id, about_kind, about_id) do update set note = excluded.note, updated_at = now();
  end if;
end $$;

create or replace function horsegpt.note_list(p_kind text default null, p_id uuid default null)
returns table (about_kind text, about_id uuid, note text, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select n.about_kind, n.about_id, n.note, n.updated_at from horsegpt_lockbox.private_notes n
  where n.link_id = horsegpt_lockbox.my_link()
    and (p_kind is null or n.about_kind = p_kind) and (p_id is null or n.about_id = p_id)
  order by n.updated_at desc limit 1000;
$$;

create table horsegpt.contact_optouts (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  all_businesses boolean not null default true,
  opted_out_at timestamptz not null default now()
);
alter table horsegpt.contact_optouts enable row level security;
alter table horsegpt.contact_optouts force row level security;
create policy contact_optouts_select on horsegpt.contact_optouts for select to authenticated using (user_id = (select auth.uid()));
create policy contact_optouts_insert on horsegpt.contact_optouts for insert to authenticated
  with check (user_id = (select auth.uid()) and horsegpt.is_member());
create policy contact_optouts_update on horsegpt.contact_optouts for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy contact_optouts_delete on horsegpt.contact_optouts for delete to authenticated using (user_id = (select auth.uid()));

-- ===========================================================================
-- 12. REPORTS: posts, comments and messages too; urgent reasons first and alert admins (SOC-14/17/19/26)
--     (same function signatures as day one tracks; bodies extended)
-- ===========================================================================
alter table horsegpt.reports drop constraint if exists reports_target_kind_check;
alter table horsegpt.reports add constraint reports_target_kind_check
  check (target_kind in ('profile', 'animal', 'member', 'post', 'comment', 'message'));
create index reports_urgent_idx on horsegpt.reports (created_at) where status = 'open' and reason in ('minor', 'animal_welfare');

create or replace function horsegpt.report_item(p_kind text, p_id uuid, p_reason text, p_note text default null)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_owner uuid; v_report uuid; r record;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.is_admin() and (
       select count(*) from horsegpt.reports x
       where x.reporter = v_me and x.created_at > now() - interval '1 day') >= 10 then
    raise exception 'HG_REPORT_LIMIT: 10 reports a day; try again tomorrow' using errcode = '54000';
  end if;
  if p_reason is null or p_reason not in ('spam', 'fake', 'harassment', 'animal_welfare', 'minor', 'inappropriate', 'other') then
    raise exception 'HG_BAD_REASON: pick a reason' using errcode = '22023';
  end if;
  if p_kind = 'profile' then
    select p.owner_id into v_owner from horsegpt.profiles p where p.id = p_id and p.visibility <> 'private';
  elsif p_kind = 'animal' then
    select a.owner_id into v_owner from horsegpt.animals a where a.id = p_id and a.visibility = 'members';
  elsif p_kind = 'member' then
    select a.user_id into v_owner from horsegpt.accounts a where a.user_id = p_id;
  elsif p_kind = 'post' then
    select p.author into v_owner from horsegpt.posts p
    where p.id = p_id and horsegpt.post_visible(p.author, p.audience, p.team_profile_id, p.hidden_at);
  elsif p_kind = 'comment' then
    select c.author into v_owner from horsegpt.post_comments c where c.id = p_id and horsegpt.can_see_post(c.post_id);
  elsif p_kind = 'message' then
    select horsegpt.user_of_link(d.sender_link) into v_owner from horsegpt_lockbox.dm_messages d
    where d.id = p_id and exists (select 1 from horsegpt_lockbox.dm_members m
                                  where m.thread_id = d.thread_id and m.link_id = horsegpt_lockbox.my_link());
  else
    raise exception 'HG_BAD_KIND: unknown thing to report' using errcode = '22023';
  end if;
  if v_owner is null then raise exception 'HG_NOT_FOUND: nothing to report' using errcode = '22023'; end if;
  if v_owner = v_me then raise exception 'HG_OWN_ITEM: you cannot report yourself' using errcode = '22023'; end if;
  insert into horsegpt.reports (reporter, target_kind, target_id, target_owner, reason, note)
  values (v_me, p_kind, p_id, v_owner, p_reason, nullif(left(btrim(coalesce(p_note, '')), 1000), ''))
  on conflict (reporter, target_kind, target_id) where status = 'open' do nothing
  returning id into v_report;
  -- urgent reasons alert every admin at once (pick for SOC-19)
  if v_report is not null and p_reason in ('minor', 'animal_welfare') then
    for r in select ad.user_id from horsegpt.admins ad loop
      perform horsegpt.notify(r.user_id, 'safety', 'urgent_report',
        case p_reason when 'minor' then 'Urgent report: a minor may be at risk' else 'Urgent report: animal welfare' end,
        null, '/admin/reports', null, 'report', v_report);
    end loop;
  end if;
  return 'ok';
end $$;

create or replace function horsegpt.admin_reports(p_status text default 'open')
returns table (id uuid, target_kind text, target_id uuid, target_label text, target_href text, target_hidden boolean,
               reason text, note text, reporter_name text, owner_name text, status text, created_at timestamptz,
               resolved_at timestamptz, same_target_open int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then
    raise exception 'Only an admin can see reports' using errcode = '42501';
  end if;
  return query
    select r.id, r.target_kind, r.target_id,
           coalesce(case r.target_kind
             when 'profile' then (select p.name from horsegpt.profiles p where p.id = r.target_id)
             when 'animal' then (select an.name from horsegpt.animals an where an.id = r.target_id)
             when 'post' then (select left(coalesce(po.body, '[photo or share]'), 80) from horsegpt.posts po where po.id = r.target_id)
             when 'comment' then (select left(pc.body, 80) from horsegpt.post_comments pc where pc.id = r.target_id)
             when 'message' then (select 'Message: ' || left(coalesce(d.body, '[attachment]'), 60) from horsegpt_lockbox.dm_messages d where d.id = r.target_id)
             else (select ta.first_name || ' ' || ta.last_name from horsegpt.accounts ta where ta.user_id = r.target_id) end,
             'Removed'),
           case r.target_kind
             when 'profile' then (select '/profiles/' || p.slug from horsegpt.profiles p where p.id = r.target_id)
             when 'animal' then (select '/profiles/' || p.slug from horsegpt.animals an
                                 join horsegpt.profiles p on p.id = an.farm_id where an.id = r.target_id)
             when 'post' then '/posts/' || r.target_id
             when 'comment' then (select '/posts/' || pc.post_id from horsegpt.post_comments pc where pc.id = r.target_id)
             when 'message' then '/admin/reports/' || r.id
             else (select '/members/' || ta.member_no from horsegpt.accounts ta where ta.user_id = r.target_id) end,
           case r.target_kind
             when 'profile' then (select p.hidden_at is not null from horsegpt.profiles p where p.id = r.target_id)
             when 'animal' then (select an.hidden_at is not null from horsegpt.animals an where an.id = r.target_id)
             when 'post' then (select po.hidden_at is not null from horsegpt.posts po where po.id = r.target_id)
             when 'comment' then (select pc.hidden_at is not null from horsegpt.post_comments pc where pc.id = r.target_id)
             when 'message' then (select d.hidden_at is not null from horsegpt_lockbox.dm_messages d where d.id = r.target_id)
             else false end,
           r.reason, r.note,
           coalesce((select ra.first_name || ' ' || ra.last_name from horsegpt.accounts ra where ra.user_id = r.reporter), 'UNKNOWN'),
           coalesce((select oa.first_name || ' ' || oa.last_name from horsegpt.accounts oa where oa.user_id = r.target_owner), 'UNKNOWN'),
           r.status, r.created_at, r.resolved_at,
           (select count(*)::int from horsegpt.reports r2
             where r2.target_kind = r.target_kind and r2.target_id = r.target_id and r2.status = 'open')
    from horsegpt.reports r
    where r.status = coalesce(p_status, r.status)
    order by (r.status = 'open' and r.reason in ('minor', 'animal_welfare')) desc, r.created_at desc limit 500;
end $$;

create or replace function horsegpt.admin_resolve_report(p_report uuid, p_action text, p_note text default null)
returns int language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); r horsegpt.reports%rowtype; v_n int;
begin
  if not horsegpt.is_admin() then
    raise exception 'Only an admin can act on reports' using errcode = '42501';
  end if;
  if p_action not in ('hide', 'no_action') then
    raise exception 'Unknown action' using errcode = '22023';
  end if;
  select * into r from horsegpt.reports where id = p_report for update;
  if not found or r.status <> 'open' then
    raise exception 'HG_NOT_OPEN: this report is already closed' using errcode = '22023';
  end if;
  if p_action = 'hide' then
    perform set_config('horsegpt.allow_hide', 'on', true);
    if r.target_kind = 'profile' then
      update horsegpt.profiles set hidden_at = now(), hidden_by = v_me where id = r.target_id and hidden_at is null;
    elsif r.target_kind = 'animal' then
      update horsegpt.animals set hidden_at = now(), hidden_by = v_me where id = r.target_id and hidden_at is null;
    elsif r.target_kind = 'post' then
      update horsegpt.posts set hidden_at = now(), hidden_by = v_me where id = r.target_id and hidden_at is null;
    elsif r.target_kind = 'comment' then
      update horsegpt.post_comments set hidden_at = now(), hidden_by = v_me where id = r.target_id and hidden_at is null;
    elsif r.target_kind = 'message' then
      update horsegpt_lockbox.dm_messages set hidden_at = now(), hidden_by = v_me where id = r.target_id and hidden_at is null;
    else
      update horsegpt.profiles set hidden_at = now(), hidden_by = v_me where owner_id = r.target_id and hidden_at is null;
      update horsegpt.animals set hidden_at = now(), hidden_by = v_me where owner_id = r.target_id and hidden_at is null;
      update horsegpt.posts set hidden_at = now(), hidden_by = v_me where author = r.target_id and hidden_at is null;
      update horsegpt.post_comments set hidden_at = now(), hidden_by = v_me where author = r.target_id and hidden_at is null;
    end if;
    perform set_config('horsegpt.allow_hide', 'off', true);
  end if;
  with closed as (
    update horsegpt.reports
       set status = case when p_action = 'hide' then 'hidden' else 'no_action' end, resolved_at = now(), resolved_by = v_me
     where target_kind = r.target_kind and target_id = r.target_id and status = 'open'
     returning id)
  insert into horsegpt.report_actions (report_id, action, note, acted_by)
  select c.id, p_action, nullif(left(btrim(coalesce(p_note, '')), 500), ''), v_me from closed c;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- ===========================================================================
-- 13. DATA EXPORT AND LOGIN EMAIL CHANGES
--     (freeze/ban is admin_set_member_status() and data requests are horsegpt.data_requests, both from other areas)
-- ===========================================================================
-- The member's own data in one JSON file (export). Chats and messages included; other people's private data not.
create or replace function horsegpt.my_data_export()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_link uuid := horsegpt_lockbox.my_link();
begin
  if v_link is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  return jsonb_build_object(
    'exported_at', now(),
    'account', (select to_jsonb(a) - 'invite_id' from horsegpt.accounts a where a.user_id = v_me),
    'login_email', (select u.email from auth.users u where u.id = v_me),
    'setup_answers', coalesce((select jsonb_agg(to_jsonb(s) - 'user_id') from horsegpt.setup_answers s where s.user_id = v_me), '[]'),
    'add_later', coalesce((select jsonb_agg(to_jsonb(s) - 'user_id') from horsegpt.add_later s where s.user_id = v_me), '[]'),
    'pages', coalesce((select jsonb_agg(to_jsonb(p)) from horsegpt.profiles p where p.owner_id = v_me), '[]'),
    'horses', coalesce((select jsonb_agg(to_jsonb(an)) from horsegpt.animals an where an.owner_id = v_me), '[]'),
    'follows', coalesce((select jsonb_agg(to_jsonb(f) - 'follower') from horsegpt.follows f where f.follower = v_me), '[]'),
    'posts', coalesce((select jsonb_agg(to_jsonb(p)) from horsegpt.posts p where p.author = v_me), '[]'),
    'comments', coalesce((select jsonb_agg(to_jsonb(c)) from horsegpt.post_comments c where c.author = v_me), '[]'),
    'invites_sent', coalesce((select jsonb_agg(to_jsonb(i)) from horsegpt.my_invites() i), '[]'),
    'private_notes', coalesce((select jsonb_agg(to_jsonb(n) - 'link_id') from horsegpt_lockbox.private_notes n where n.link_id = v_link), '[]'),
    'chats', coalesce((select jsonb_agg(jsonb_build_object('title', c.title, 'created_at', c.created_at,
                 'messages', (select jsonb_agg(jsonb_build_object('role', m.role, 'content', m.content, 'at', m.created_at) order by m.created_at)
                              from horsegpt_lockbox.messages m where m.conversation_id = c.id)))
               from horsegpt_lockbox.conversations c where c.link_id = v_link), '[]'),
    'messages_sent', coalesce((select jsonb_agg(jsonb_build_object('thread', d.thread_id, 'body', d.body, 'at', d.created_at))
               from horsegpt_lockbox.dm_messages d where d.sender_link = v_link), '[]'),
    'children', coalesce((select jsonb_agg(to_jsonb(ch)) from horsegpt.my_children() ch), '[]'));
end $$;

-- Login email changes (PRO-49): logged in the lockbox whenever Supabase Auth changes a login email.
create table horsegpt_lockbox.email_changes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  old_email text,
  new_email text,
  changed_at timestamptz not null default now()
);
create index email_changes_user_idx on horsegpt_lockbox.email_changes (user_id);
alter table horsegpt_lockbox.email_changes enable row level security;
alter table horsegpt_lockbox.email_changes force row level security;

create or replace function horsegpt.log_email_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email is distinct from old.email and exists (select 1 from horsegpt.accounts a where a.user_id = new.id) then
    insert into horsegpt_lockbox.email_changes (user_id, old_email, new_email) values (new.id, old.email, new.email);
    perform horsegpt.notify(new.id, 'account', 'email_changed', 'Your login email was changed', null, '/me', null, null, null);
  end if;
  return new;
end $$;
drop trigger if exists horsegpt_on_auth_user_email on auth.users;
create trigger horsegpt_on_auth_user_email after update of email on auth.users
  for each row execute function horsegpt.log_email_change();

create or replace function horsegpt.my_email_changes()
returns table (old_email text, new_email text, changed_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select e.old_email, e.new_email, e.changed_at from horsegpt_lockbox.email_changes e
  where e.user_id = (select auth.uid()) and horsegpt.is_member() order by e.changed_at desc limit 100;
$$;

create or replace function horsegpt.admin_email_changes(p_user uuid)
returns table (old_email text, new_email text, changed_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can see this' using errcode = '42501'; end if;
  return query select e.old_email, e.new_email, e.changed_at from horsegpt_lockbox.email_changes e
               where e.user_id = p_user order by e.changed_at desc limit 100;
end $$;

-- ===========================================================================
-- 14. DAILY REMINDERS (scheduled job): invite expiry (3 days before) and unopened (after 7 days) for senders
--     who turned invite reminders on; child rider turning 18
--     (30 days before, to the parent); Add later items the member asked to be reminded about.
-- ===========================================================================
create or replace function horsegpt.run_daily_reminders()
returns int language plpgsql volatile security definer set search_path = '' as $$
declare v_n int := 0; r record;
begin
  for r in select i.id, i.created_by from horsegpt.invite_links i
           where i.used_at is null and i.revoked_at is null and i.expiry_reminded_at is null and i.created_by is not null
             and i.expires_at between now() and now() + interval '3 days' loop
    if horsegpt.notify(r.created_by, 'invite_reminders', 'invite_expiring', 'An invite you sent expires in 3 days',
                       null, '/invite', null, 'invite', r.id) is not null then v_n := v_n + 1; end if;
    update horsegpt.invite_links set expiry_reminded_at = now() where id = r.id;
  end loop;
  for r in select i.id, i.created_by from horsegpt.invite_links i
           where i.used_at is null and i.revoked_at is null and i.opened_at is null and i.unopened_reminded_at is null
             and i.created_by is not null and i.expires_at > now()
             and coalesce(i.sent_at, i.created_at) < now() - interval '7 days' loop
    if horsegpt.notify(r.created_by, 'invite_reminders', 'invite_unopened', 'An invite you sent has not been opened yet',
                       null, '/invite', null, 'invite', r.id) is not null then v_n := v_n + 1; end if;
    update horsegpt.invite_links set unopened_reminded_at = now() where id = r.id;
  end loop;
  for r in select c.id, l.user_id from horsegpt_lockbox.child_riders c join horsegpt_lockbox.links l on l.link_id = c.guardian_link
           where c.moved_at is null and c.adult_notice_at is null and c.adult_on between current_date and current_date + 30 loop
    if horsegpt.notify(r.user_id, 'reminders', 'child_turning_18', 'Your child rider turns 18 soon: move them to their own account',
                       null, '/me/family', null, null, null) is not null then v_n := v_n + 1; end if;
    update horsegpt_lockbox.child_riders set adult_notice_at = now() where id = r.id;
  end loop;
  for r in select a.user_id, a.question_id from horsegpt.add_later a
           where a.done_at is null and a.remind_at <= now() and a.reminded_at is null loop
    if horsegpt.notify(r.user_id, 'reminders', 'add_later', 'A profile question is waiting for you', null, '/me',
                       null, null, null) is not null then v_n := v_n + 1; end if;
    update horsegpt.add_later set reminded_at = now() where user_id = r.user_id and question_id = r.question_id;
  end loop;
  return v_n;
end $$;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('horsegpt-daily-reminders', '0 15 * * *', 'select horsegpt.run_daily_reminders()');
  end if;
end $$;

-- ===========================================================================
-- 15. STORAGE: two private buckets. post-media: author writes in their own folder; readers must be able to see
--     a post that uses the file. dm-media: <thread>/<sender>/file; only the thread's members read.
-- ===========================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-media', 'post-media', false, 52428800,
        array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime']),
       ('dm-media', 'dm-media', false, 52428800,
        array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime', 'application/pdf'])
on conflict (id) do nothing;

create policy horsegpt_post_media_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'post-media' and (storage.foldername(name))[1] = (select auth.uid())::text and horsegpt.is_member());
create policy horsegpt_post_media_select on storage.objects for select to authenticated
  using (bucket_id = 'post-media' and horsegpt.is_member()
         and ((storage.foldername(name))[1] = (select auth.uid())::text or horsegpt.post_media_ok(name)));
create policy horsegpt_post_media_delete on storage.objects for delete to authenticated
  using (bucket_id = 'post-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy horsegpt_dm_media_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'dm-media' and (storage.foldername(name))[2] = (select auth.uid())::text
              and horsegpt.dm_folder_ok((storage.foldername(name))[1]));
create policy horsegpt_dm_media_select on storage.objects for select to authenticated
  using (bucket_id = 'dm-media' and horsegpt.dm_folder_ok((storage.foldername(name))[1]));
create policy horsegpt_dm_media_delete on storage.objects for delete to authenticated
  using (bucket_id = 'dm-media' and (storage.foldername(name))[2] = (select auth.uid())::text);

-- ===========================================================================
-- 16. SEED: setup questions and lists from setup-questions.json
-- ===========================================================================
insert into horsegpt.setup_questions (id, role, sort, ask, fills, multi, spec) values
('R0', 'rider', 10, 'First, who is this account for?', 'account.parent_managed', false, $sq${"id": "R0", "ask": "First, who is this account for?", "chips": ["I'm signing up for myself", "I'm a parent setting up my child's account"], "optional": true, "branch": {"I'm signing up for myself": "continue as normal", "I'm a parent setting up my child's account": "parent-managed account: the parent sets it up and approves it, for a rider under 13 (COPPA)"}, "fills": "account.parent_managed", "note": "Pick, awaiting Kinnon's yes. Riders under 18 get accounts. Riders 13 to 17 sign up like everyone else. Only riders under 13 would use the parent path.", "sources": ["https://www.ftc.gov/legal-library/browse/rules/childrens-online-privacy-protection-rule-coppa"]}$sq$::jsonb),
('R1', 'rider', 20, 'Which events do you run?', 'rider.events', true, $sq${"id": "R1", "ask": "Which events do you run?", "chips": "shared_lists.events", "multi": true, "fills": "rider.events", "extra_chip": "Just ride for fun", "branch": {"Just ride for fun": "set rider.status=for_fun; skip R2, R3, R4"}, "skip_if": "rider.events known (e.g. Trainer already answered)"}$sq$::jsonb),
('R2', 'rider', 30, 'Is ''{display_name}'' the name you compete under?', 'person.competes_as', false, $sq${"id": "R2", "ask": "Is '{display_name}' the name you compete under?", "ask_if_farm": "Is '{farm.name}' the name you compete under, or do you compete under your own name?", "chips": ["Yes, that's it", "My own name", "A different name"], "chips_if_farm": ["My own name", "{farm.name}", "A different name"], "branch": {"A different name": "follow-up: 'What name are you announced under?' (typed)"}, "fills": "person.competes_as", "why": "WPRA's member form has a separate 'Announced Name' next to legal name; NRHA lets a business/ranch be the member with a contact name.", "sources": ["https://wpra.com/pdfs/WPRA0067-WPRA_Member_Form_2025-Barrel_Racing-i.pdf", "https://nrha.com/media/2025/2025_Membership_Application.pdf"]}$sq$::jsonb),
('R3', 'rider', 40, 'Which associations?', 'rider.associations', true, $sq${"id": "R3", "ask": "Which associations?", "chips": "shared_lists.associations_by_event filtered by rider.events (dedupe, max 8 chips + Other + None yet)", "multi": true, "fills": "rider.associations"}$sq$::jsonb),
('R4', 'rider', 50, 'From shared_lists.levels_by_association for the FIRST association picked', 'rider.levels', false, $sq${"id": "R4", "ask": "From shared_lists.levels_by_association for the FIRST association picked", "fills": "rider.levels", "note": "Other associations' levels go to 'Add later'.", "skip_if": "rider.associations is empty or only 'Local jackpots' / 'None yet'"}$sq$::jsonb),
('R5', 'rider', 60, 'Do you ride your own horses?', 'rider.horse_source', false, $sq${"id": "R5", "ask": "Do you ride your own horses?", "chips": ["Mine: add one now", "Mine: add later", "Other people's", "Both"], "fills": "rider.horse_source", "branch": {"Mine: add one now": "go to O2a (horse name), skipping O2", "Both": "offer O2 'Add your first horse?'", "Mine: add later": "'Add a horse' goes to Add later"}, "skip_if": "Owner role picked (we ask O2 directly)", "ask_if_not_owner": "Do you ride your own horses? You can add one now.", "why": "Combines 'own horses?' and 'add your first horse?' into one tap for riders who did not pick Horse owner."}$sq$::jsonb),
('T1', 'trainer', 70, 'Do you take outside horses?', 'trainer.takes_outside_horses', false, $sq${"id": "T1", "ask": "Do you take outside horses?", "chips": ["Yes, open to the public", "Private, by invite", "No, just my own"], "fills": "trainer.takes_outside_horses"}$sq$::jsonb),
('T2', 'trainer', 80, 'What do you train for?', 'rider.events (shared)', true, $sq${"id": "T2", "ask": "What do you train for?", "chips": "shared_lists.events", "multi": true, "fills": "rider.events (shared)", "skip_if": "rider.events known"}$sq$::jsonb),
('T3', 'trainer', 90, 'What do you offer?', 'trainer.services', true, $sq${"id": "T3", "ask": "What do you offer?", "chips": ["Starting colts", "Finishing / tune-ups", "Lessons", "Clinics", "Sale horses"], "multi": true, "fills": "trainer.services", "skip_if": "T1 = No, just my own"}$sq$::jsonb),
('T4', 'trainer', 100, 'Do you train under your own name or a program name?', 'trainer.program_name / trainer.location', false, $sq${"id": "T4", "ask": "Do you train under your own name or a program name?", "ask_if_farm": "Do you train out of {farm.name}?", "chips": ["My own name", "A program name", "Out of {farm.name}"], "fills": "trainer.program_name / trainer.location"}$sq$::jsonb),
('O1', 'owner', 110, 'How many horses do you have?', 'owner.horse_count_band', false, $sq${"id": "O1", "ask": "How many horses do you have?", "chips": ["1", "2-5", "6-15", "16+"], "fills": "owner.horse_count_band"}$sq$::jsonb),
('O2', 'owner', 120, 'Add your first horse now?', null, false, $sq${"id": "O2", "ask": "Add your first horse now?", "chips": ["Yes, add one", "Later"], "branch": {"Yes, add one": "O2a"}}$sq$::jsonb),
('O2a', 'owner', 130, 'What''s the horse''s name? Registered name or barn name both work.', 'horses[0].name', false, $sq${"id": "O2a", "ask": "What's the horse's name? Registered name or barn name both work.", "input": "typed, with registry lookup as they type", "fills": "horses[0].name"}$sq$::jsonb),
('O2b', 'owner', 140, 'Is that the registered name or the barn name?', 'horses[0].name_type', false, $sq${"id": "O2b", "ask": "Is that the registered name or the barn name?", "chips": ["Registered name", "Barn name", "Not registered"], "fills": "horses[0].name_type", "skip_if": "registry lookup found an exact match (then show the match: 'Is this the one?' Yes / No)"}$sq$::jsonb),
('O2c', 'owner', 150, 'Which registry?', 'horses[0].registry', false, $sq${"id": "O2c", "ask": "Which registry?", "chips": "shared_lists.registries", "fills": "horses[0].registry", "skip_if": "name_type = Barn name or Not registered, or lookup matched"}$sq$::jsonb),
('O3', 'owner', 160, 'Where does {horse} live?', 'horses[0].lives_at', false, $sq${"id": "O3", "ask": "Where does {horse} live?", "chips": ["At home", "At {farm.name}", "Boarded elsewhere", "With a trainer"], "fills": "horses[0].lives_at", "skip_if": "Farm or ranch picked (default to farm, editable on preview)"}$sq$::jsonb),
('B1', 'breeder', 170, 'Do you stand stallions, or breed your own mares?', 'breeder.program', false, $sq${"id": "B1", "ask": "Do you stand stallions, or breed your own mares?", "chips": ["Stand stallions", "Breed my mares", "Both", "Raise and sell young horses"], "fills": "breeder.program"}$sq$::jsonb),
('B2', 'breeder', 180, 'Add your stallion? Name is enough for now.', 'breeder.stallions[0].name', false, $sq${"id": "B2", "ask": "Add your stallion? Name is enough for now.", "ask_if": "B1 in [Stand stallions, Both]", "input": "typed + registry lookup", "chips": ["Add later"], "fills": "breeder.stallions[0].name"}$sq$::jsonb),
('B3', 'breeder', 190, 'Where does he stand?', 'breeder.stallions[0].standing_at', false, $sq${"id": "B3", "ask": "Where does he stand?", "ask_if": "B2 answered", "chips": ["At {farm.name}", "Another farm (type it)"], "fills": "breeder.stallions[0].standing_at", "skip_if": "Farm or ranch picked and person accepts default", "why": "State QH stallion form asks 'Name of Farm' where the stallion stands, separate from owner.", "source": "https://www.in.gov/hrc/qh/files/QH-Stallion-Form-2027-FINAL-COPY.pdf"}$sq$::jsonb),
('B4', 'breeder', 200, 'Which bloodlines do you breed for?', 'breeder.bloodlines', true, $sq${"id": "B4", "ask": "Which bloodlines do you breed for?", "input": "typed", "chips": "suggested from sires/grandsires in the pedigrees of horses they added (registry data), else none", "multi": true, "fills": "breeder.bloodlines", "optional": true}$sq$::jsonb),
('P1', 'producer', 210, 'What''s your event or series called?', 'producer.events[0].name', false, $sq${"id": "P1", "ask": "What's your event or series called?", "input": "typed", "fills": "producer.events[0].name"}$sq$::jsonb),
('P2', 'producer', 220, 'What kind of events?', 'producer.events[0].kind', true, $sq${"id": "P2", "ask": "What kind of events?", "chips": ["Barrel races", "Rodeos", "Ropings", "Sortings / pennings", "Horse shows", "Clinics", "Sales"], "multi": true, "fills": "producer.events[0].kind"}$sq$::jsonb),
('P3', 'producer', 230, 'Sanctioned by anyone?', 'producer.events[0].sanctioned_by', true, $sq${"id": "P3", "ask": "Sanctioned by anyone?", "chips": ["NBHA", "WPRA", "PRCA", "AQHA", "USTPA", "USTRC", "Not sanctioned (jackpot)", "Other (type it)"], "multi": true, "fills": "producer.events[0].sanctioned_by", "note": "Each body's sanctioning process differs; WPRA and PRCA have approval forms. HorseGPT only records the answer.", "sources": ["https://wpra.com/pdfs/WPRA0119-Co-Approval_Event_Roping_Form_2025-i.pdf", "https://prorodeo.org/Documents/Portal/RodeoCommittees/RodeoApprovals/2026-Stand-Alone-complete-App-1-6.pdf", "https://nbha.com/about/faq/"]}$sq$::jsonb),
('P4', 'producer', 240, 'Where are they held?', 'producer.events[0].venue', false, $sq${"id": "P4", "ask": "Where are they held?", "chips": ["At {farm.name}", "Another arena (type it)", "It moves around"], "fills": "producer.events[0].venue"}$sq$::jsonb),
('F1', 'farm', 250, 'Does your farm or ranch have its own name, or is it named after you?', 'farm.name, farm.named_after_person', false, $sq${"id": "F1", "ask": "Does your farm or ranch have its own name, or is it named after you?", "chips": ["It has its own name", "It's named after me", "No name yet"], "branch": {"It has its own name": "type it", "It's named after me": "suggest '{last_name} Ranch' / '{last_name} Farm' / type it", "No name yet": "use '{display_name}'s place' privately; Add later"}, "fills": "farm.name, farm.named_after_person", "sources": ["https://nrha.com/media/2025/2025_Membership_Application.pdf"]}$sq$::jsonb),
('F2', 'farm', 260, 'What happens at {farm.name}?', 'farm.activities', true, $sq${"id": "F2", "ask": "What happens at {farm.name}?", "chips": ["Our own horses", "Training", "Breeding", "Boarding", "Lessons", "Events / arena", "Cattle"], "multi": true, "fills": "farm.activities", "prefill": "Training if Trainer, Breeding if Breeder, Events if Producer"}$sq$::jsonb),
('F3', 'farm', 270, 'Is {farm.name} in {home.town}?', 'farm.town', false, $sq${"id": "F3", "ask": "Is {farm.name} in {home.town}?", "chips": ["Yes", "Different town"], "fills": "farm.town"}$sq$::jsonb),
('F4', 'farm', 280, 'Should people be able to find {farm.name} on HorseGPT?', 'farm.visibility', false, $sq${"id": "F4", "ask": "Should people be able to find {farm.name} on HorseGPT?", "chips": ["Yes, public", "No, keep it private"], "fills": "farm.visibility", "default": "private"}$sq$::jsonb),
('X1', 'business', 290, 'What kind of business?', 'business.types', true, $sq${"id": "X1", "ask": "What kind of business?", "chips": "shared_lists.business_types", "multi": true, "fills": "business.types"}$sq$::jsonb),
('X2', 'business', 300, 'What''s the business called?', 'business.name', false, $sq${"id": "X2", "ask": "What's the business called?", "ask_if_farm": "Is the business also {farm.name}?", "chips_if_farm": ["Yes, same name", "Different name"], "fills": "business.name"}$sq$::jsonb),
('X3', 'business', 310, 'Do you go to the horses, or do they come to you?', 'business.mode', false, $sq${"id": "X3", "ask": "Do you go to the horses, or do they come to you?", "ask_if": "types include Vet, Farrier, Hauling, Photo / video", "chips": ["I go to them", "They come to us", "Both"], "fills": "business.mode"}$sq$::jsonb),
('X4', 'business', 320, 'What area do you cover?', 'business.service_area', false, $sq${"id": "X4", "ask": "What area do you cover?", "chips": ["About 50 miles", "My state", "Several states", "Nationwide / online"], "fills": "business.service_area"}$sq$::jsonb),
('N1', 'fan', 330, 'What do you like to follow?', 'fan.follows', true, $sq${"id": "N1", "ask": "What do you like to follow?", "chips": "shared_lists.events", "multi": true, "fills": "fan.follows", "skip_if": "rider.events known (reuse)"}$sq$::jsonb),
('N2', 'fan', 340, 'Any riders, horses or events you follow?', 'fan.favorites', false, $sq${"id": "N2", "ask": "Any riders, horses or events you follow?", "input": "typed; suggestions come from live search, no fixed list", "fills": "fan.favorites", "optional": true}$sq$::jsonb),
('N3', 'fan', 350, 'Want a heads-up when they compete?', 'fan.alerts', false, $sq${"id": "N3", "ask": "Want a heads-up when they compete?", "chips": ["Yes", "No thanks"], "fills": "fan.alerts"}$sq$::jsonb);
insert into horsegpt.setup_lists (name, items) values
('events', $sq${"chips": ["Barrels", "Poles", "Breakaway", "Tie-down", "Team roping", "Goat tying", "Steer wrestling", "Bronc / bull riding", "Cutting", "Reining", "Reined cow horse", "Team penning / Ranch sorting", "Ranch riding / versatility", "English", "Trail / pleasure", "Other (type it)"], "note": "Rodeo events per PRCA (bareback, saddle bronc, bull riding, steer wrestling, team roping, tie-down roping, steer roping) plus WPRA barrel racing and breakaway. Goat tying and pole bending are youth/high-school rodeo and jackpot events (NHSRA rulebook). Order of chips should follow what the person picked earlier; barrels first is a guess for the core audience, UNKNOWN until we have usage data.", "sources": ["https://en.wikipedia.org/wiki/Professional_Rodeo_Cowboys_Association", "https://wpra.com/pdfs/WPRA0067-WPRA_Member_Form_2025-Barrel_Racing-i.pdf", "https://nhsra.com/wp-content/uploads/2026/08/NHSRA_Rulebook_3.5x5.875_2026-2028.pdf"]}$sq$::jsonb),
('associations_by_event', $sq${"Barrels": ["NBHA", "WPRA", "AQHA", "APHA", "Local jackpots"], "Poles": ["NBHA", "AQHA", "APHA", "Local jackpots"], "Breakaway": ["WPRA", "Local jackpots"], "Tie-down": ["PRCA", "Local jackpots"], "Team roping": ["USTRC", "PRCA", "Local jackpots"], "Steer wrestling": ["PRCA"], "Bronc / bull riding": ["PRCA"], "Cutting": ["NCHA", "AQHA"], "Reining": ["NRHA", "AQHA", "APHA"], "Reined cow horse": ["NRCHA"], "Team penning / Ranch sorting": ["USTPA"], "Ranch riding / versatility": ["AQHA", "APHA"], "youth_add": ["NHSRA", "NLBRA"], "always_add": ["Other (type it)", "None yet"], "UNKNOWN": "Not checked: NBHA poles divisions, Better Barrel Races, IPRA, regional rodeo associations, English discipline bodies (USEF, USHJA) and breed associations beyond AQHA/APHA/ApHC. Add after checking.", "note": "NBHA is listed under Poles only because NBHA shows are commonly held with poles; NBHA pole rules are UNKNOWN (not checked)."}$sq$::jsonb),
('levels_by_association', $sq${"NBHA": {"ask": "Which division do you usually place in?", "chips": ["1D", "2D", "3D", "4D", "Not sure yet"], "also": "Open / Senior (50+) / Teen (13-18) / Youth (0-12) classes exist; ask Open or Senior only if they say they're 50+.", "source": "https://nbha.com/about/faq/"}, "WPRA": {"ask": "Permit or card?", "chips": ["Permit", "Pro card", "Not yet"], "source": "https://wpra.com/pdfs/WPRA0067-WPRA_Member_Form_2025-Barrel_Racing-i.pdf"}, "AQHA": {"ask": "Which division do you show in?", "chips": ["Open", "Amateur", "Select", "Youth", "Not sure"], "also": "Rookie, Level 1, Level 2, Level 3 inside each division; ask only if they tap 'More detail'.", "source": "https://www.aqha.com/divisions-open-amateur-and-youth"}, "NRHA": {"ask": "Which status?", "chips": ["Professional", "Non Pro", "Youth", "Not sure"], "source": "https://nrha.com/media/2025/2025_Membership_Application.pdf"}, "NCHA": {"ask": "Which status?", "chips": ["Open", "Non-Pro", "Amateur", "Youth", "Not sure"], "note": "NCHA lists Amateur and Non-Pro as add-on statuses; 'Open' as a chip label is our wording, UNKNOWN if NCHA uses it on the form.", "source": "https://nchacutting.com/members/getting-started/membership-types"}, "USTPA": {"ask": "What's your rider rating?", "chips": ["1", "2", "3", "4", "5", "6", "7", "8", "9", "Not rated yet"], "source": "https://ustpa.com/faq/rider-rating-system-faq/"}, "USTRC": {"ask": "Do you head or heel, and what's your number?", "chips": ["Header", "Heeler", "Both"], "number": "typed; exact number range UNKNOWN (rulebook page does not list it)", "source": "https://www.ustrc.com/us/rulebook.aspx"}, "PRCA": {"ask": "Permit or card?", "chips": ["Permit", "Card", "Not yet"], "source": "https://www.prorodeo.org/Documents/Portal/Membership/MemberRenewals/2026-Permit-Application.pdf", "note": "PRCA permit application exists (link); card/permit wording on chips not checked against it, UNKNOWN."}}$sq$::jsonb),
('registries', $sq${"chips": ["AQHA", "APHA", "ApHC", "Jockey Club", "Not registered", "Not sure", "Other (type it)"], "sources": ["https://www.aqha.com/aqha-memberships", "https://apha.com/youth/youth-membership", "https://sub.appaloosa.com/pdfs/2025ApHCStallionDirectory.pdf"], "note": "Jockey Club not checked in this pass (UNKNOWN source link)."}$sq$::jsonb),
('business_types', $sq${"chips": ["Vet", "Farrier", "Feed & hay", "Tack & western wear", "Hauling", "Photo / video", "Boarding", "Training facility", "Fencing", "Real estate", "Other (type it)"], "source": "https://www.midsouthhorsereview.com/equine-business-directory-1", "note": "Directory categories found: equine vet, breeding and boarding, hay and bedding, equine realtors, farm auctioneers, equine photography, training facilities, farriers, fencing. Tack and hauling are from the brief, not from this directory."}$sq$::jsonb);

-- ===========================================================================
-- 17. GRANTS (row-level security still decides rows). anon gets only invite_preview() and share_open().
-- ===========================================================================
grant select, insert, update, delete on horsegpt.field_privacy to authenticated;
grant select, delete on horsegpt.org_members to authenticated;
grant select, insert (delegate_id, scope), delete on horsegpt.delegates to authenticated;
grant select, insert (target_kind, target_id, is_private, favorite, pinned, alerts),
  update (is_private, favorite, pinned, alerts), delete on horsegpt.follows to authenticated;
grant select, insert (target_kind, target_id), delete on horsegpt.mutes to authenticated;
grant select on horsegpt.page_revisions, horsegpt.page_claims to authenticated;
grant select, delete on horsegpt.handles to authenticated;
grant select, insert, update, delete on horsegpt.setup_questions, horsegpt.setup_lists to authenticated;
grant select on horsegpt.setup_answers, horsegpt.add_later, horsegpt.setup_progress to authenticated;
grant select on horsegpt.invite_share_links to authenticated;
grant select on horsegpt.outbound_events to authenticated;
grant select, insert (category, in_app, email), update (in_app, email) on horsegpt.notification_prefs to authenticated;
grant select, update (read_at), delete on horsegpt.notifications to authenticated;
grant select, insert (body, media, audience, team_profile_id, share_kind, share_ref, share_snapshot),
  update (body, media, audience, team_profile_id), delete on horsegpt.posts to authenticated;
grant select, insert (post_id, tag_kind, tag_id), delete on horsegpt.post_tags to authenticated;
grant select, insert (post_id, body), delete on horsegpt.post_comments to authenticated;
grant select, insert (post_id, kind), update (kind), delete on horsegpt.post_reactions to authenticated;
grant select, insert (all_businesses), update (all_businesses), delete on horsegpt.contact_optouts to authenticated;

grant all on horsegpt.field_privacy, horsegpt.org_members, horsegpt.delegates, horsegpt.follows, horsegpt.mutes,
  horsegpt.page_revisions, horsegpt.page_claims, horsegpt.handles,
  horsegpt.setup_questions, horsegpt.setup_lists, horsegpt.setup_answers, horsegpt.add_later, horsegpt.setup_progress,
  horsegpt.invite_share_links, horsegpt.notification_prefs, horsegpt.notifications, horsegpt.posts, horsegpt.post_tags,
  horsegpt.post_comments, horsegpt.post_reactions, horsegpt.contact_optouts to service_role;
grant select, update (tries, next_try_at, sent_at, delivered_at, last_error) on horsegpt.outbound_events to service_role;

-- Every function this file creates: no default PUBLIC execute.
do $$
declare
  v_mine text[] := array[
    'account_active', 'is_minor_account', 'display_name', 'has_blocked_me', 'blocked_either', 'guard_account_age',
    'is_team_member', 'is_team_admin', 'can_act_for', 'share_team', 'follows_member', 'is_connected', 'field_visible',
    'member_card', 'member_profile', 'guard_profile_fields', 'log_page_revision', 'make_unclaimed_page', 'claim_page',
    'withdraw_claim', 'approve_claim_internal', 'admin_decide_claim', 'service_verify_website_claim',
    'service_claim_website', 'admin_claims', 'admin_set_verified', 'admin_reassign_page', 'set_handle',
    'team_add_member', 'team_accept', 'team_set_role', 'team_remove', 'team_list', 'member_search', 'page_search',
    'setup_start', 'setup_answer', 'setup_finish', 'add_later_set', 'initials', 'guardian_add_child', 'my_children',
    'guardian_update_child', 'guardian_remove_child', 'guardian_release_child', 'invite_set_note', 'invite_preview',
    'invite_resend', 'create_team_invite', 'my_share_link', 'share_open', 'service_share_invite',
    'service_invite_for_mail', 'service_mark_invite_sent', 'invite_list', 'invite_downline', 'handle_new_user',
    'guard_outbound_events', 'emit_event', 'member_no_of', 'emit_invite_events', 'emit_account_made',
    'emit_inviter_corrected', 'service_emit_billing_event', 'service_outbound_batch', 'service_outbound_result',
    'notification_pref', 'my_notification_prefs', 'notify', 'notifications_mark_read', 'service_notify_followers',
    'service_pending_emails', 'on_follow', 'post_visible', 'can_see_post', 'post_author', 'guard_social_rows',
    'on_social_insert', 'my_feed', 'my_connections', 'apply_day_one_follows', 'user_of_link', 'dm_can_message',
    'dm_other', 'dm_open', 'dm_send', 'dm_threads', 'dm_messages', 'dm_mark_read', 'dm_delete_message',
    'dm_folder_ok', 'post_media_ok', 'admin_reported_message', 'note_set', 'note_list', 'report_item',
    'admin_reports', 'admin_resolve_report', 'my_data_export', 'log_email_change', 'my_email_changes', 'admin_email_changes',
    'run_daily_reminders'];
  r record;
begin
  for r in select p.oid::regprocedure as f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'horsegpt' and p.proname = any (v_mine) loop
    execute 'revoke all on function ' || r.f || ' from public, anon';
  end loop;
end $$;

-- helpers used inside row-level rules and storage rules (must be callable by the signed-in role)
grant execute on function horsegpt.account_active(uuid), horsegpt.is_minor_account(uuid), horsegpt.display_name(uuid),
  horsegpt.has_blocked_me(uuid), horsegpt.blocked_either(uuid), horsegpt.is_team_member(uuid), horsegpt.is_team_admin(uuid),
  horsegpt.can_act_for(uuid), horsegpt.is_connected(uuid, uuid), horsegpt.post_visible(uuid, text, uuid, timestamptz),
  horsegpt.can_see_post(uuid), horsegpt.post_author(uuid), horsegpt.dm_folder_ok(text), horsegpt.post_media_ok(text)
  to authenticated;
-- member and admin functions
grant execute on function horsegpt.member_profile(uuid), horsegpt.member_search(text, int),
  horsegpt.page_search(text, text[], text, int), horsegpt.make_unclaimed_page(text, text, text, text, uuid),
  horsegpt.claim_page(uuid, text, text), horsegpt.withdraw_claim(uuid), horsegpt.admin_decide_claim(uuid, text, text),
  horsegpt.admin_claims(text), horsegpt.admin_set_verified(uuid, boolean), horsegpt.admin_reassign_page(uuid, uuid, text),
  horsegpt.set_handle(text, uuid, text), horsegpt.team_add_member(uuid, bigint, text), horsegpt.team_accept(uuid),
  horsegpt.team_set_role(uuid, uuid, text), horsegpt.team_remove(uuid, uuid), horsegpt.team_list(uuid),
  horsegpt.setup_start(int), horsegpt.setup_answer(text, jsonb, boolean, int), horsegpt.setup_finish(),
  horsegpt.add_later_set(text, boolean, timestamptz), horsegpt.guardian_add_child(text, text, date, text),
  horsegpt.my_children(), horsegpt.guardian_update_child(uuid, text, text, boolean, text),
  horsegpt.guardian_remove_child(uuid), horsegpt.guardian_release_child(uuid, text), horsegpt.invite_set_note(uuid, text),
  horsegpt.invite_resend(uuid), horsegpt.create_team_invite(uuid, text, text, text), horsegpt.my_share_link(),
  horsegpt.invite_downline(uuid, int), horsegpt.my_notification_prefs(), horsegpt.notifications_mark_read(uuid[]),
  horsegpt.my_feed(timestamptz, int), horsegpt.my_connections(int), horsegpt.apply_day_one_follows(),
  horsegpt.dm_can_message(uuid), horsegpt.dm_open(uuid), horsegpt.dm_send(uuid, text, jsonb, jsonb), horsegpt.dm_threads(),
  horsegpt.dm_messages(uuid, timestamptz, int), horsegpt.dm_mark_read(uuid), horsegpt.dm_delete_message(uuid),
  horsegpt.admin_reported_message(uuid), horsegpt.note_set(text, uuid, text), horsegpt.note_list(text, uuid),
  horsegpt.my_data_export(), horsegpt.my_email_changes(),
  horsegpt.admin_email_changes(uuid)
  to authenticated;
-- the join page and share landing page (signed out)
grant execute on function horsegpt.invite_preview(text), horsegpt.share_open(text) to anon, authenticated;
-- server only (edge functions with the service key, scheduled job)
grant execute on function horsegpt.service_verify_website_claim(uuid), horsegpt.service_claim_website(uuid),
  horsegpt.service_share_invite(text, text), horsegpt.service_invite_for_mail(uuid), horsegpt.service_mark_invite_sent(uuid),
  horsegpt.service_emit_billing_event(text, text, uuid, bigint, text, timestamptz, jsonb),
  horsegpt.service_outbound_batch(int), horsegpt.service_outbound_result(uuid, boolean, text),
  horsegpt.service_notify_followers(text, uuid, text, text, text), horsegpt.service_pending_emails(int),
  horsegpt.run_daily_reminders()
  to service_role;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then
    grant execute on function horsegpt.log_email_change() to supabase_auth_admin;
  end if;
end $$;
