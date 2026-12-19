-- HorseGPT: Wave 5 groups, barn announcements, meet horse people, fan judging and fantasy (2026-12-17).
-- Target: Supabase project "HorseGPT APP", schemas horsegpt and horsegpt_lockbox only. Nothing here touches
-- fleet_ops, mail or public. No money moves through anything in this file.
--
-- PLAIN-ENGLISH SUMMARY (for a non-programmer)
--   Groups, clubs and teams (feature map #55, #53, #56, #283)
--     * Any adult member can start a club, team, riding group, horse ownership group, rescue or therapy program
--       page. It has its own page, members, join requests, posts and a group chat.
--     * Joining: "open" groups let members join in one tap, "ask" groups need an admin to say yes, "invite only"
--       groups need an invite. Riders under 18 can join groups. Being in the same group does NOT let an adult
--       message a child privately: the normal under-18 message rule still applies.
--     * Group chat messages are kept in the private lockbox (like direct messages). Only group members read them.
--     * Ownership groups: the owners of one horse share updates. The owner can invite every co-owner on file
--       (from the horse's people list or horse shares) in one tap.
--     * Rescues and therapy programs (and any group) can show a link to their OWN donation page. HorseGPT takes no
--       money: it is a plain https link only.
--     * Every group, member, post and chat message can be reported; blocking a member hides them everywhere.
--   Barn announcements (#54)
--     * A barn owner or manager sends one announcement to everyone on the barn, to clients only, or to staff only.
--       Each person gets an in-app notice. People who are not on the barn never see it.
--   Ride sharing and stats (#58)
--     * Share one ride from your training log to the feed or to a group as a card; see rides, minutes and distance
--       for the month.
--   Meet horse people (#59, #291)
--     * Off by default. Only members who are 18 or older (checked in the database) can switch it on. Members under
--       18 never see it and can never be shown. A card shows only to people who also switched it on.
--       Messaging opens only after both people tap "Interested". Every card can be reported or blocked.
--   Fan judging and fantasy (#57, #285) - points only, no money, no prizes
--     * Fan judging: a member scores a run along with the judges, then sees the official score when it's posted.
--     * Fantasy: pick up to 5 horse-and-rider pairs for an event before it starts; points come from real results;
--       a leaderboard per event. Under-18 players show as initials.
--   Reports: report_item now also takes group, group_post, group_message and meet_profile (redefined from its
--   last definition in 20261216140000_horsegpt_profiles_social.sql), and admins can hide them.
--
-- UNDO (run as the database owner)
--   drop table if exists horsegpt_lockbox.group_messages, horsegpt.group_posts, horsegpt.group_members,
--     horsegpt.groups, horsegpt.barn_announcements, horsegpt.meet_choices, horsegpt.meet_profiles,
--     horsegpt.fan_scores, horsegpt.fantasy_picks cascade;
--   -- then drop every function listed in v_mine in the grants section at the end, and re-run from
--   -- 20261216140000_horsegpt_profiles_social.sql the bodies of report_item, admin_reports, admin_resolve_report
--   -- and the reports_target_kind_check constraint.

-- ===========================================================================
-- 0. SHARED HELPERS
-- ===========================================================================

-- Name to show for another member inside groups, boards and cards. Under-18 members show as initials unless the
-- signed-in member is connected to them (Kinnon: children's names are never shown publicly).
create or replace function horsegpt.safe_name(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case
           when a.user_id = (select auth.uid()) then horsegpt.display_name(a.user_id)
           when a.adult_on > current_date and not horsegpt.is_connected((select auth.uid()), a.user_id)
             then 'Young rider ' || horsegpt.initials(a.first_name, a.last_name)
           else horsegpt.display_name(a.user_id) end
  from horsegpt.accounts a where a.user_id = p_user and horsegpt.is_member();
$$;

-- 18 or older, checked in the database: signed up as 18+ (or has turned 18 since) and not under 18 today.
create or replace function horsegpt.is_adult_account(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.accounts a
                 where a.user_id = p_user and a.status = 'active'
                   and (a.adult_on is null or a.adult_on <= current_date)
                   and (a.is_18_plus is true or (a.adult_on is not null and a.adult_on <= current_date)));
$$;

-- ===========================================================================
-- 1. GROUPS, CLUBS, TEAMS, OWNERSHIP GROUPS
-- ===========================================================================
create table horsegpt.groups (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 60),
  name text not null check (char_length(btrim(name)) between 2 and 80),
  kind text not null default 'club'
    check (kind in ('club', 'team', 'riding_group', 'ownership', 'rescue', 'therapy', 'other')),
  about text check (about is null or char_length(about) <= 2000),
  city text check (city is null or char_length(city) <= 80),
  state text check (state is null or state ~ '^[A-Z]{2}$'),
  join_rule text not null default 'ask' check (join_rule in ('open', 'ask', 'invite')),
  visibility text not null default 'members' check (visibility in ('members', 'hidden')),
  -- the group's OWN donation page; HorseGPT never takes money (link only, https only)
  donate_url text check (donate_url is null or (donate_url ~ '^https://[^\s<>"]+$' and char_length(donate_url) <= 300)),
  animal_id uuid references horsegpt.animals (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  hidden_at timestamptz,
  hidden_by uuid references auth.users (id) on delete set null,
  constraint groups_ownership_horse check (kind <> 'ownership' or animal_id is not null)
);
create index groups_owner_idx on horsegpt.groups (owner_id);
create index groups_animal_idx on horsegpt.groups (animal_id);
create index groups_hidden_by_idx on horsegpt.groups (hidden_by);
create index groups_name_idx on horsegpt.groups (lower(name) text_pattern_ops);
create index groups_state_idx on horsegpt.groups (state);
create trigger groups_touch before update on horsegpt.groups for each row execute function horsegpt.touch_updated_at();

-- Members. The owner has a row with role 'owner'. status: active, requested (asked to join), invited.
create table horsegpt.group_members (
  group_id uuid not null references horsegpt.groups (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member')),
  status text not null default 'active' check (status in ('active', 'requested', 'invited')),
  invited_by uuid references auth.users (id) on delete set null,
  request_note text check (request_note is null or char_length(request_note) <= 300),
  chat_read_at timestamptz,
  created_at timestamptz not null default now(),
  joined_at timestamptz,
  primary key (group_id, user_id)
);
create index group_members_user_idx on horsegpt.group_members (user_id, status);
create index group_members_invited_by_idx on horsegpt.group_members (invited_by);

create table horsegpt.group_posts (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references horsegpt.groups (id) on delete cascade,
  author uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body text check (body is null or char_length(body) <= 3000),
  share_kind text check (share_kind is null or share_kind in ('ride', 'ride_stats')),
  share_snapshot jsonb check (share_snapshot is null or (jsonb_typeof(share_snapshot) = 'object' and pg_column_size(share_snapshot) <= 4000)),
  created_at timestamptz not null default now(),
  hidden_at timestamptz,
  hidden_by uuid references auth.users (id) on delete set null,
  constraint group_posts_not_empty check (coalesce(char_length(btrim(body)), 0) > 0 or share_kind is not null),
  constraint group_posts_share_pair check ((share_kind is null) = (share_snapshot is null))
);
create index group_posts_group_idx on horsegpt.group_posts (group_id, created_at desc);
create index group_posts_author_idx on horsegpt.group_posts (author, created_at desc);
create index group_posts_hidden_by_idx on horsegpt.group_posts (hidden_by);

-- Group chat message bodies sit in the private lockbox, like direct messages.
create table horsegpt_lockbox.group_messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references horsegpt.groups (id) on delete cascade,
  sender_link uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  hidden_at timestamptz,
  hidden_by uuid references auth.users (id) on delete set null
);
create index group_messages_group_idx on horsegpt_lockbox.group_messages (group_id, created_at desc);
create index group_messages_sender_idx on horsegpt_lockbox.group_messages (sender_link, created_at desc);
create index group_messages_hidden_by_idx on horsegpt_lockbox.group_messages (hidden_by);

alter table horsegpt.groups enable row level security;
alter table horsegpt.groups force row level security;
alter table horsegpt.group_members enable row level security;
alter table horsegpt.group_members force row level security;
alter table horsegpt.group_posts enable row level security;
alter table horsegpt.group_posts force row level security;
alter table horsegpt_lockbox.group_messages enable row level security;
alter table horsegpt_lockbox.group_messages force row level security;

-- helpers (security definer so the read rules don't recurse)
create or replace function horsegpt.group_role(p_group uuid)
returns text language sql stable security definer set search_path = '' as $$
  select m.role from horsegpt.group_members m
  where m.group_id = p_group and m.user_id = (select auth.uid()) and m.status = 'active' and horsegpt.is_member();
$$;

create or replace function horsegpt.in_group(p_group uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.group_role(p_group) is not null;
$$;

create or replace function horsegpt.group_admin(p_group uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(horsegpt.group_role(p_group) in ('owner', 'admin'), false);
$$;

-- Can the signed-in member see the group's page (name, about, member count, donation link)?
create or replace function horsegpt.group_visible(p_group uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and exists (
    select 1 from horsegpt.groups g
    where g.id = p_group
      and (horsegpt.is_admin()
           or g.owner_id = (select auth.uid())
           or (g.hidden_at is null and horsegpt.account_active(g.owner_id) and not horsegpt.blocked_either(g.owner_id)
               and (g.visibility = 'members' or horsegpt.in_group(g.id)
                    or exists (select 1 from horsegpt.group_members m where m.group_id = g.id
                               and m.user_id = (select auth.uid()) and m.status = 'invited')))));
$$;

create policy groups_select on horsegpt.groups for select to authenticated using (horsegpt.group_visible(id));
-- Writes go through group_create / group_update (checks, slug, owner row). Owner may delete.
create policy groups_delete on horsegpt.groups for delete to authenticated using (owner_id = (select auth.uid()));

-- Members see the active member list of their groups; you always see your own rows; admins see everything.
create policy group_members_select on horsegpt.group_members for select to authenticated
  using (user_id = (select auth.uid()) or horsegpt.is_admin()
         or (horsegpt.in_group(group_id) and status = 'active' and not horsegpt.blocked_either(user_id))
         or horsegpt.group_admin(group_id));

create policy group_posts_select on horsegpt.group_posts for select to authenticated
  using (author = (select auth.uid()) or horsegpt.is_admin()
         or (hidden_at is null and horsegpt.in_group(group_id) and horsegpt.account_active(author)
             and not horsegpt.blocked_either(author)));
create policy group_posts_delete on horsegpt.group_posts for delete to authenticated
  using (author = (select auth.uid()) or horsegpt.group_admin(group_id));

-- group_messages: no policies, no grants. Reached only through group_chat_* functions.

-- Make a slug from a name, unique among groups.
create or replace function horsegpt.group_slug_for(p_name text)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_base text; v_slug text; i int := 0;
begin
  v_base := trim(both '-' from regexp_replace(lower(coalesce(p_name, '')), '[^a-z0-9]+', '-', 'g'));
  v_base := left(coalesce(nullif(v_base, ''), 'group'), 48);
  v_base := trim(both '-' from v_base);
  if char_length(v_base) < 3 then v_base := v_base || '-group'; end if;
  v_slug := v_base;
  while exists (select 1 from horsegpt.groups g where g.slug = v_slug) loop
    i := i + 1;
    v_slug := v_base || '-' || i;
  end loop;
  return v_slug;
end $$;

-- Start a group. Adults only (a group runner moderates its posts and chat). 5 new groups a day.
create or replace function horsegpt.group_create(p_name text, p_kind text, p_about text default null,
  p_join_rule text default 'ask', p_visibility text default 'members', p_city text default null,
  p_state text default null, p_donate_url text default null, p_animal uuid default null)
returns table (id uuid, slug text)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare v_me uuid := (select auth.uid()); v_id uuid; v_slug text;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.is_adult_account(v_me) then
    raise exception 'HG_ADULTS_ONLY: an adult starts a group; ask a parent, coach or trainer to start it and add you' using errcode = '42501';
  end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt.groups g
       where g.owner_id = v_me and g.created_at > now() - interval '1 day') >= 5 then
    raise exception 'HG_RATE_LIMIT: 5 new groups a day; try again tomorrow' using errcode = '54000';
  end if;
  if p_kind = 'ownership' then
    if p_animal is null then raise exception 'HG_PICK_HORSE: pick the horse this group is for' using errcode = '22023'; end if;
    if not (exists (select 1 from horsegpt.animals a where a.id = p_animal and a.owner_id = v_me)
            or exists (select 1 from horsegpt.animal_ties t where t.animal_id = p_animal and t.party_user_id = v_me
                       and t.role in ('owner', 'co_owner') and t.status = 'active')) then
      raise exception 'HG_NOT_OWNER: only an owner of this horse can start its ownership group' using errcode = '42501';
    end if;
  elsif p_animal is not null then
    raise exception 'HG_BAD_KIND: only ownership groups are tied to a horse' using errcode = '22023';
  end if;
  v_slug := horsegpt.group_slug_for(p_name);
  insert into horsegpt.groups (owner_id, slug, name, kind, about, city, state, join_rule, visibility, donate_url, animal_id)
  values (v_me, v_slug, btrim(p_name), coalesce(p_kind, 'club'), nullif(btrim(coalesce(p_about, '')), ''),
          nullif(btrim(coalesce(p_city, '')), ''), nullif(upper(btrim(coalesce(p_state, ''))), ''),
          coalesce(p_join_rule, 'ask'), coalesce(p_visibility, 'members'), nullif(btrim(coalesce(p_donate_url, '')), ''), p_animal)
  returning groups.id into v_id;
  insert into horsegpt.group_members (group_id, user_id, role, status, joined_at) values (v_id, v_me, 'owner', 'active', now());
  return query select v_id, v_slug;
end $$;

-- Group admins change the page (not the owner, slug, horse or hidden state).
create or replace function horsegpt.group_update(p_group uuid, p_name text, p_about text, p_join_rule text,
  p_visibility text, p_city text, p_state text, p_donate_url text)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not horsegpt.group_admin(p_group) then raise exception 'HG_NOT_ALLOWED: group admins only' using errcode = '42501'; end if;
  update horsegpt.groups set name = btrim(p_name), about = nullif(btrim(coalesce(p_about, '')), ''),
         join_rule = coalesce(p_join_rule, join_rule), visibility = coalesce(p_visibility, visibility),
         city = nullif(btrim(coalesce(p_city, '')), ''), state = nullif(upper(btrim(coalesce(p_state, ''))), ''),
         donate_url = nullif(btrim(coalesce(p_donate_url, '')), '')
   where id = p_group;
end $$;

-- One group's page, for the signed-in member (0 rows when they can't see it).
create or replace function horsegpt.group_page(p_slug text)
returns table (id uuid, slug text, name text, kind text, about text, city text, state text, join_rule text,
               visibility text, donate_url text, animal_id uuid, animal_name text, owner_id uuid, member_count int,
               my_role text, my_status text, pending_requests int, created_at timestamptz, hidden boolean)
language sql stable security definer set search_path = '' as $$
  select g.id, g.slug, g.name, g.kind, g.about, g.city, g.state, g.join_rule, g.visibility, g.donate_url, g.animal_id,
         case when g.animal_id is not null and horsegpt.in_group(g.id) then (select a.name from horsegpt.animals a where a.id = g.animal_id) end,
         g.owner_id,
         (select count(*)::int from horsegpt.group_members m where m.group_id = g.id and m.status = 'active'
            and horsegpt.account_active(m.user_id)),
         (select m.role from horsegpt.group_members m where m.group_id = g.id and m.user_id = (select auth.uid()) and m.status = 'active'),
         (select m.status from horsegpt.group_members m where m.group_id = g.id and m.user_id = (select auth.uid())),
         case when horsegpt.group_admin(g.id) then
           (select count(*)::int from horsegpt.group_members m where m.group_id = g.id and m.status = 'requested') else 0 end,
         g.created_at, g.hidden_at is not null
  from horsegpt.groups g
  where g.slug = p_slug and horsegpt.group_visible(g.id);
$$;

-- My groups (active, invited, asked), newest activity first.
create or replace function horsegpt.my_groups()
returns table (id uuid, slug text, name text, kind text, member_count int, my_role text, my_status text,
               last_activity timestamptz, unread int)
language sql stable security definer set search_path = '' as $$
  select g.id, g.slug, g.name, g.kind,
         (select count(*)::int from horsegpt.group_members x where x.group_id = g.id and x.status = 'active'),
         m.role, m.status,
         greatest(g.created_at,
                  (select max(p.created_at) from horsegpt.group_posts p where p.group_id = g.id and p.hidden_at is null),
                  (select max(gm.created_at) from horsegpt_lockbox.group_messages gm where gm.group_id = g.id and gm.hidden_at is null)),
         case when m.status = 'active' then
           (select count(*)::int from horsegpt_lockbox.group_messages gm
             where gm.group_id = g.id and gm.hidden_at is null and gm.sender_link <> horsegpt_lockbox.my_link()
               and gm.created_at > coalesce(m.chat_read_at, m.joined_at, '-infinity'::timestamptz)
               and not horsegpt.blocked_either(horsegpt.user_of_link(gm.sender_link))) else 0 end
  from horsegpt.group_members m join horsegpt.groups g on g.id = m.group_id
  where m.user_id = (select auth.uid()) and horsegpt.is_member() and horsegpt.group_visible(g.id)
  order by (m.status = 'invited') desc, 8 desc nulls last
  limit 200;
$$;

-- Find groups: name / about contains the words, optional state and kind. Hidden groups never show.
create or replace function horsegpt.group_search(p_q text default null, p_state text default null, p_kind text default null,
  p_limit int default 30)
returns table (id uuid, slug text, name text, kind text, about text, city text, state text, join_rule text,
               member_count int, my_status text)
language sql stable security definer set search_path = '' as $$
  select g.id, g.slug, g.name, g.kind, left(g.about, 200), g.city, g.state, g.join_rule,
         (select count(*)::int from horsegpt.group_members m where m.group_id = g.id and m.status = 'active'),
         (select m.status from horsegpt.group_members m where m.group_id = g.id and m.user_id = (select auth.uid()))
  from horsegpt.groups g
  where g.visibility = 'members' and g.hidden_at is null and horsegpt.group_visible(g.id)
    and (coalesce(btrim(p_q), '') = '' or g.name ilike '%' || btrim(p_q) || '%' or g.about ilike '%' || btrim(p_q) || '%')
    and (coalesce(p_state, '') = '' or g.state = upper(p_state))
    and (coalesce(p_kind, '') = '' or g.kind = p_kind)
  order by (select count(*) from horsegpt.group_members m where m.group_id = g.id and m.status = 'active') desc, g.created_at desc
  limit greatest(1, least(coalesce(p_limit, 30), 100));
$$;

-- Join (open), ask to join (ask), or accept an invite. Returns 'active' or 'requested'.
create or replace function horsegpt.group_join(p_group uuid, p_note text default null)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); g horsegpt.groups%rowtype; v_status text; r record;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.group_visible(p_group) then raise exception 'HG_NOT_FOUND: that group is not here' using errcode = '22023'; end if;
  select * into g from horsegpt.groups where id = p_group;
  select m.status into v_status from horsegpt.group_members m where m.group_id = p_group and m.user_id = v_me;
  if v_status = 'active' then return 'active'; end if;
  if v_status = 'invited' or g.join_rule = 'open' then
    insert into horsegpt.group_members (group_id, user_id, role, status, joined_at) values (p_group, v_me, 'member', 'active', now())
    on conflict (group_id, user_id) do update set status = 'active', joined_at = now();
    return 'active';
  end if;
  if g.join_rule = 'invite' then
    raise exception 'HG_INVITE_ONLY: this group is invite only; ask someone in it to invite you' using errcode = '42501';
  end if;
  if v_status = 'requested' then return 'requested'; end if;
  if (select count(*) from horsegpt.group_members m where m.user_id = v_me and m.status = 'requested'
        and m.created_at > now() - interval '1 day') >= 20 then
    raise exception 'HG_RATE_LIMIT: 20 join requests a day; try again tomorrow' using errcode = '54000';
  end if;
  insert into horsegpt.group_members (group_id, user_id, role, status, request_note)
  values (p_group, v_me, 'member', 'requested', nullif(left(btrim(coalesce(p_note, '')), 300), ''));
  for r in select m.user_id from horsegpt.group_members m where m.group_id = p_group and m.status = 'active' and m.role in ('owner', 'admin') loop
    perform horsegpt.notify(r.user_id, 'invites', 'group_request', 'Someone asked to join ' || g.name, null,
      '/groups/' || g.slug || '?show=members', v_me, 'group', p_group);
  end loop;
  return 'requested';
end $$;

-- A group admin says yes or no to a join request.
create or replace function horsegpt.group_answer_request(p_group uuid, p_user uuid, p_accept boolean)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_slug text; v_name text;
begin
  if not horsegpt.group_admin(p_group) then raise exception 'HG_NOT_ALLOWED: group admins only' using errcode = '42501'; end if;
  if not exists (select 1 from horsegpt.group_members m where m.group_id = p_group and m.user_id = p_user and m.status = 'requested') then
    raise exception 'HG_NOT_FOUND: no request from that member' using errcode = '22023';
  end if;
  select g.slug, g.name into v_slug, v_name from horsegpt.groups g where g.id = p_group;
  if p_accept then
    update horsegpt.group_members set status = 'active', joined_at = now() where group_id = p_group and user_id = p_user;
    perform horsegpt.notify(p_user, 'invites', 'group_joined', 'You''re in ' || v_name, null, '/groups/' || v_slug,
      (select auth.uid()), 'group', p_group);
  else
    delete from horsegpt.group_members where group_id = p_group and user_id = p_user;
  end if;
end $$;

-- Invite a member by member number. Under-18 members can be invited only by someone the youth rule lets message
-- them (they follow the inviter or share a farm/team).
create or replace function horsegpt.group_invite(p_group uuid, p_member_no bigint)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_user uuid; v_why text; v_slug text; v_name text;
begin
  if not horsegpt.group_admin(p_group) then raise exception 'HG_NOT_ALLOWED: group admins only' using errcode = '42501'; end if;
  select a.user_id into v_user from horsegpt.accounts a where a.member_no = p_member_no and a.status = 'active';
  if v_user is null then raise exception 'HG_NOT_FOUND: no member with that number' using errcode = '22023'; end if;
  v_why := horsegpt.dm_can_message(v_user);
  if v_why = 'youth_rule' then
    raise exception 'HG_YOUTH_RULE: this member is under 18; they can join by asking, or be invited by someone they follow' using errcode = '42501';
  elsif v_why <> 'ok' then
    raise exception 'HG_NOT_FOUND: you can''t invite this member' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.group_members m where m.invited_by = v_me and m.created_at > now() - interval '1 day') >= 100 then
    raise exception 'HG_RATE_LIMIT: 100 invites a day; try again tomorrow' using errcode = '54000';
  end if;
  insert into horsegpt.group_members (group_id, user_id, role, status, invited_by) values (p_group, v_user, 'member', 'invited', v_me)
  on conflict (group_id, user_id) do update set status = case when horsegpt.group_members.status = 'requested' then 'active'
                                                              else horsegpt.group_members.status end,
                                                joined_at = case when horsegpt.group_members.status = 'requested' then now()
                                                                 else horsegpt.group_members.joined_at end;
  select g.slug, g.name into v_slug, v_name from horsegpt.groups g where g.id = p_group;
  perform horsegpt.notify(v_user, 'invites', 'group_invite', 'You''re invited to ' || v_name, null, '/groups/' || v_slug, v_me, 'group', p_group);
  return 'invited';
end $$;

-- Ownership group: invite every co-owner of the horse on file (animal_ties owner/co_owner, horse shares).
create or replace function horsegpt.group_invite_owners(p_group uuid)
returns int language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); g horsegpt.groups%rowtype; v_n int := 0; r record;
begin
  if not horsegpt.group_admin(p_group) then raise exception 'HG_NOT_ALLOWED: group admins only' using errcode = '42501'; end if;
  select * into g from horsegpt.groups where id = p_group;
  if g.kind <> 'ownership' or g.animal_id is null then raise exception 'HG_BAD_KIND: ownership groups only' using errcode = '22023'; end if;
  for r in
    select distinct u from (
      select a.owner_id u from horsegpt.animals a where a.id = g.animal_id
      union select t.party_user_id from horsegpt.animal_ties t
        where t.animal_id = g.animal_id and t.role in ('owner', 'co_owner') and t.status = 'active' and t.party_user_id is not null
      union select s.user_id from horsegpt.horse_shares s
        where s.animal_id = g.animal_id and s.revoked_at is null and (s.expires_at is null or s.expires_at > now())) x
    where u is not null and u <> v_me and horsegpt.account_active(u) and horsegpt.dm_can_message(u) = 'ok'
      and not exists (select 1 from horsegpt.group_members m where m.group_id = p_group and m.user_id = u)
  loop
    insert into horsegpt.group_members (group_id, user_id, role, status, invited_by) values (p_group, r.u, 'member', 'invited', v_me);
    perform horsegpt.notify(r.u, 'invites', 'group_invite', 'You''re invited to ' || g.name, null, '/groups/' || g.slug, v_me, 'group', p_group);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- Leave a group (the owner can't leave; they delete the group or hand it over later).
create or replace function horsegpt.group_leave(p_group uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if horsegpt.group_role(p_group) = 'owner' then
    raise exception 'HG_OWNER_STAYS: the owner can''t leave; delete the group instead' using errcode = '22023';
  end if;
  delete from horsegpt.group_members where group_id = p_group and user_id = (select auth.uid());
end $$;

-- Group admins remove a member or make them an admin.
create or replace function horsegpt.group_set_member(p_group uuid, p_user uuid, p_action text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_role text;
begin
  if not horsegpt.group_admin(p_group) then raise exception 'HG_NOT_ALLOWED: group admins only' using errcode = '42501'; end if;
  select m.role into v_role from horsegpt.group_members m where m.group_id = p_group and m.user_id = p_user;
  if v_role is null then raise exception 'HG_NOT_FOUND: not in this group' using errcode = '22023'; end if;
  if v_role = 'owner' then raise exception 'HG_OWNER_STAYS: the owner can''t be changed here' using errcode = '22023'; end if;
  if p_action = 'remove' then
    delete from horsegpt.group_members where group_id = p_group and user_id = p_user;
  elsif p_action in ('admin', 'member') then
    if horsegpt.group_role(p_group) <> 'owner' then raise exception 'HG_NOT_ALLOWED: only the owner changes admins' using errcode = '42501'; end if;
    if horsegpt.is_minor_account(p_user) and p_action = 'admin' then
      raise exception 'HG_ADULTS_ONLY: group admins are 18 or older' using errcode = '22023';
    end if;
    update horsegpt.group_members set role = p_action where group_id = p_group and user_id = p_user and status = 'active';
  else
    raise exception 'Unknown action' using errcode = '22023';
  end if;
end $$;

-- The member list (group members only). can_message says whether the normal message rules let you write to
-- them privately (the under-18 rule is not loosened by sharing a group).
create or replace function horsegpt.group_member_list(p_group uuid)
returns table (user_id uuid, display_name text, member_no bigint, role text, status text, request_note text,
               joined_at timestamptz, is_me boolean, can_message boolean, is_young boolean)
language sql stable security definer set search_path = '' as $$
  select m.user_id, horsegpt.safe_name(m.user_id),
         case when not horsegpt.is_minor_account(m.user_id) or horsegpt.is_connected((select auth.uid()), m.user_id)
              then a.member_no end,
         m.role, m.status, case when horsegpt.group_admin(p_group) then m.request_note end, m.joined_at,
         m.user_id = (select auth.uid()),
         m.user_id <> (select auth.uid()) and horsegpt.dm_can_message(m.user_id) = 'ok',
         horsegpt.is_minor_account(m.user_id)
  from horsegpt.group_members m join horsegpt.accounts a on a.user_id = m.user_id
  where m.group_id = p_group and a.status = 'active'
    and (horsegpt.in_group(p_group) or horsegpt.is_admin())
    and (m.status = 'active' or horsegpt.group_admin(p_group))
    and not horsegpt.blocked_either(m.user_id)
  order by (m.status = 'requested') desc, case m.role when 'owner' then 0 when 'admin' then 1 else 2 end, m.joined_at
  limit 1000;
$$;

-- ---- posts ----------------------------------------------------------------
create or replace function horsegpt.group_post_add(p_group uuid, p_body text, p_share_kind text default null,
  p_share jsonb default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid; r record; g horsegpt.groups%rowtype;
begin
  if not horsegpt.in_group(p_group) then raise exception 'HG_NOT_MEMBER: join the group to post' using errcode = '42501'; end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt.group_posts p
       where p.author = v_me and p.created_at > now() - interval '1 day') >= 30 then
    raise exception 'HG_RATE_LIMIT: 30 a day; try again tomorrow' using errcode = '54000';
  end if;
  insert into horsegpt.group_posts (group_id, author, body, share_kind, share_snapshot)
  values (p_group, v_me, nullif(left(btrim(coalesce(p_body, '')), 3000), ''), p_share_kind, p_share)
  returning id into v_id;
  select * into g from horsegpt.groups where id = p_group;
  for r in select m.user_id from horsegpt.group_members m where m.group_id = p_group and m.status = 'active' and m.user_id <> v_me
             limit 500 loop
    perform horsegpt.notify(r.user_id, 'comments', 'group_post', 'New post in ' || g.name, null, '/groups/' || g.slug, v_me, 'group_post', v_id);
  end loop;
  return v_id;
end $$;

create or replace function horsegpt.group_post_list(p_group uuid, p_before timestamptz default null, p_limit int default 20)
returns table (id uuid, author uuid, author_name text, body text, share_kind text, share_snapshot jsonb,
               created_at timestamptz, mine boolean, can_delete boolean)
language sql stable security definer set search_path = '' as $$
  select p.id, p.author, horsegpt.safe_name(p.author), p.body, p.share_kind, p.share_snapshot, p.created_at,
         p.author = (select auth.uid()), p.author = (select auth.uid()) or horsegpt.group_admin(p.group_id)
  from horsegpt.group_posts p
  where p.group_id = p_group and (horsegpt.in_group(p_group) or horsegpt.is_admin())
    and p.hidden_at is null and horsegpt.account_active(p.author) and not horsegpt.blocked_either(p.author)
    and p.created_at < coalesce(p_before, 'infinity'::timestamptz)
  order by p.created_at desc
  limit greatest(1, least(coalesce(p_limit, 20), 100));
$$;

create or replace function horsegpt.group_post_delete(p_post uuid)
returns void language sql volatile security definer set search_path = '' as $$
  delete from horsegpt.group_posts p where p.id = p_post
    and (p.author = (select auth.uid()) or horsegpt.group_admin(p.group_id));
$$;

-- ---- group chat (bodies in the lockbox) ---------------------------------------------
create or replace function horsegpt.group_chat_send(p_group uuid, p_body text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := horsegpt_lockbox.my_link(); v_id uuid;
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.in_group(p_group) then raise exception 'HG_NOT_MEMBER: join the group to chat' using errcode = '42501'; end if;
  if coalesce(char_length(btrim(p_body)), 0) = 0 then raise exception 'HG_EMPTY: write a message first' using errcode = '22023'; end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt_lockbox.group_messages d
       where d.sender_link = v_me and d.created_at > now() - interval '1 day') >= 200 then
    raise exception 'HG_RATE_LIMIT: 200 group messages a day; try again tomorrow' using errcode = '54000';
  end if;
  insert into horsegpt_lockbox.group_messages (group_id, sender_link, body)
  values (p_group, v_me, left(btrim(p_body), 2000)) returning id into v_id;
  update horsegpt.group_members set chat_read_at = now() where group_id = p_group and user_id = (select auth.uid());
  return v_id;
end $$;

-- Newest first. Members only. Blocked senders and hidden messages left out (you still see your own).
create or replace function horsegpt.group_chat_messages(p_group uuid, p_before timestamptz default null, p_limit int default 50)
returns table (id uuid, sender uuid, sender_name text, mine boolean, body text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select d.id, horsegpt.user_of_link(d.sender_link), horsegpt.safe_name(horsegpt.user_of_link(d.sender_link)),
         d.sender_link = horsegpt_lockbox.my_link(), d.body, d.created_at
  from horsegpt_lockbox.group_messages d
  where d.group_id = p_group and horsegpt.in_group(p_group)
    and (d.hidden_at is null or d.sender_link = horsegpt_lockbox.my_link())
    and horsegpt.account_active(horsegpt.user_of_link(d.sender_link))
    and not horsegpt.blocked_either(horsegpt.user_of_link(d.sender_link))
    and d.created_at < coalesce(p_before, 'infinity'::timestamptz)
  order by d.created_at desc
  limit greatest(1, least(coalesce(p_limit, 50), 200));
$$;

create or replace function horsegpt.group_chat_mark_read(p_group uuid)
returns void language sql volatile security definer set search_path = '' as $$
  update horsegpt.group_members set chat_read_at = now()
  where group_id = p_group and user_id = (select auth.uid()) and status = 'active';
$$;

create or replace function horsegpt.group_chat_delete(p_id uuid)
returns void language sql volatile security definer set search_path = '' as $$
  delete from horsegpt_lockbox.group_messages where id = p_id and sender_link = horsegpt_lockbox.my_link();
$$;

-- ===========================================================================
-- 2. RIDE SHARING AND STATS (training_logs)
-- ===========================================================================
-- This month's (or any month's) rides, minutes and distance for the signed-in rider.
create or replace function horsegpt.ride_stats(p_month date default null)
returns table (month date, rides int, minutes int, distance_m numeric, horses int)
language sql stable security definer set search_path = '' as $$
  select date_trunc('month', coalesce(p_month, current_date))::date,
         count(*)::int, coalesce(sum(t.minutes), 0)::int, coalesce(sum(t.distance_m), 0),
         count(distinct t.animal_id)::int
  from horsegpt.training_logs t
  where t.rider_id = (select auth.uid()) and horsegpt.is_member() and t.kind <> 'rest'
    and t.on_date >= date_trunc('month', coalesce(p_month, current_date))::date
    and t.on_date < (date_trunc('month', coalesce(p_month, current_date)) + interval '1 month')::date;
$$;

-- My recent rides to pick from when sharing.
create or replace function horsegpt.my_recent_rides(p_limit int default 20)
returns table (id uuid, on_date date, kind text, minutes int, distance_m numeric, what text, horse_name text)
language sql stable security definer set search_path = '' as $$
  select t.id, t.on_date, t.kind, t.minutes, t.distance_m, t.what, a.name
  from horsegpt.training_logs t left join horsegpt.animals a on a.id = t.animal_id
  where t.rider_id = (select auth.uid()) and horsegpt.is_member() and t.kind <> 'rest'
  order by t.on_date desc, t.created_at desc
  limit greatest(1, least(coalesce(p_limit, 20), 100));
$$;

-- The card for one ride (only what is safe to share: no notes, no route, no video).
create or replace function horsegpt.ride_card(p_log uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('kind', 'ride', 'log_id', t.id, 'on_date', t.on_date, 'ride_kind', t.kind,
           'minutes', t.minutes, 'distance_m', round(t.distance_m), 'what', left(t.what, 140),
           'horse_name', case when a.visibility = 'members' then a.name end))
  from horsegpt.training_logs t left join horsegpt.animals a on a.id = t.animal_id
  where t.id = p_log and t.rider_id = (select auth.uid()) and horsegpt.is_member();
$$;

-- Share a ride to a group (p_group) or to the feed (p_group null). Returns the new post id.
create or replace function horsegpt.ride_share(p_log uuid, p_group uuid default null, p_note text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_card jsonb := horsegpt.ride_card(p_log); v_text text; v_id uuid;
begin
  if v_card is null then raise exception 'HG_NOT_FOUND: pick one of your own rides' using errcode = '22023'; end if;
  if p_group is not null then
    return horsegpt.group_post_add(p_group, p_note, 'ride', v_card);
  end if;
  v_text := concat_ws(E'\n', nullif(left(btrim(coalesce(p_note, '')), 2000), ''),
    'Ride: ' || concat_ws(' · ', to_char((v_card ->> 'on_date')::date, 'Mon FMDD'), v_card ->> 'horse_name',
      (v_card ->> 'minutes') || ' min', case when (v_card ->> 'distance_m') is not null
        then round(((v_card ->> 'distance_m')::numeric / 1609.344), 1) || ' mi' end));
  insert into horsegpt.posts (author, body, audience) values ((select auth.uid()), v_text, 'followers') returning id into v_id;
  return v_id;
end $$;

-- Share this month's stats card to a group.
create or replace function horsegpt.ride_stats_share(p_group uuid, p_note text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare s record;
begin
  select * into s from horsegpt.ride_stats(null);
  return horsegpt.group_post_add(p_group, p_note, 'ride_stats',
    jsonb_build_object('kind', 'ride_stats', 'month', s.month, 'rides', s.rides, 'minutes', s.minutes,
                       'distance_m', round(s.distance_m), 'horses', s.horses));
end $$;

-- ===========================================================================
-- 3. BARN ANNOUNCEMENTS (owner or manager -> everyone / clients / staff on the barn)
-- ===========================================================================
create table horsegpt.barn_announcements (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  sender_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  audience text not null check (audience in ('everyone', 'clients', 'staff')),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  sent_count int not null default 0 check (sent_count >= 0),
  created_at timestamptz not null default now(),
  hidden_at timestamptz,
  hidden_by uuid references auth.users (id) on delete set null
);
create index barn_announcements_barn_idx on horsegpt.barn_announcements (barn_id, created_at desc);
create index barn_announcements_sender_idx on horsegpt.barn_announcements (sender_id);
create index barn_announcements_hidden_by_idx on horsegpt.barn_announcements (hidden_by);
alter table horsegpt.barn_announcements enable row level security;
alter table horsegpt.barn_announcements force row level security;

-- Who is on a barn, by audience: barn care team (barn_members) and page team (org_members). Clients = client role.
create or replace function horsegpt._barn_people(p_barn uuid, p_audience text)
returns table (user_id uuid)
language sql stable security definer set search_path = '' as $$
  select distinct x.u from (
    select p.owner_id u, 'owner' r from horsegpt.profiles p where p.id = p_barn and p.kind in ('farm', 'business')
    union all
    select m.user_id, m.role from horsegpt.barn_members m
      where m.barn_id = p_barn and m.accepted_at is not null and m.removed_at is null
    union all
    select o.user_id, o.role from horsegpt.org_members o where o.profile_id = p_barn and o.status = 'active') x
  where horsegpt._active(x.u)
    and (p_audience = 'everyone' or (p_audience = 'clients' and x.r = 'client')
         or (p_audience = 'staff' and x.r <> 'client'));
$$;

-- May the signed-in member send announcements for this barn? (owner, delegate, manager, page team admin)
create or replace function horsegpt.barn_can_announce(p_barn uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and (horsegpt._barn_access((select auth.uid()), p_barn, 'manage')
                                   or horsegpt.is_team_admin(p_barn));
$$;

-- Is the signed-in member someone this announcement is for (or its sender / a barn manager)?
create or replace function horsegpt.barn_announcement_for_me(p_barn uuid, p_audience text, p_sender uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and (
    p_sender = (select auth.uid()) or horsegpt.barn_can_announce(p_barn)
    or exists (select 1 from horsegpt._barn_people(p_barn, p_audience) bp where bp.user_id = (select auth.uid())));
$$;

create policy barn_announcements_select on horsegpt.barn_announcements for select to authenticated
  using (horsegpt.is_admin()
         or (hidden_at is null and horsegpt.barn_announcement_for_me(barn_id, audience, sender_id)
             and not horsegpt.blocked_either(sender_id)));
create policy barn_announcements_delete on horsegpt.barn_announcements for delete to authenticated
  using (sender_id = (select auth.uid()));

-- Barns I can send announcements for.
create or replace function horsegpt.my_announce_barns()
returns table (barn_id uuid, name text, slug text, clients int, staff int)
language sql stable security definer set search_path = '' as $$
  select p.id, p.name, p.slug,
         (select count(*)::int from horsegpt._barn_people(p.id, 'clients')),
         (select count(*)::int from horsegpt._barn_people(p.id, 'staff') s where s.user_id <> (select auth.uid()))
  from horsegpt.profiles p
  where p.kind in ('farm', 'business') and horsegpt.barn_can_announce(p.id)
    and (p.owner_id = (select auth.uid())
         or exists (select 1 from horsegpt.barn_members m where m.barn_id = p.id and m.user_id = (select auth.uid()))
         or exists (select 1 from horsegpt.org_members o where o.profile_id = p.id and o.user_id = (select auth.uid())))
  order by p.name;
$$;

-- Send one announcement. Each person on the chosen audience gets an in-app notice. 20 a day per sender.
create or replace function horsegpt.barn_announce(p_barn uuid, p_audience text, p_title text, p_body text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid; v_n int := 0; r record; v_slug text;
begin
  if not horsegpt.barn_can_announce(p_barn) then
    raise exception 'HG_NOT_ALLOWED: only the barn owner or a manager sends announcements' using errcode = '42501';
  end if;
  if p_audience is null or p_audience not in ('everyone', 'clients', 'staff') then
    raise exception 'HG_BAD_AUDIENCE: pick who it is for' using errcode = '22023';
  end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt.barn_announcements a
       where a.sender_id = v_me and a.created_at > now() - interval '1 day') >= 20 then
    raise exception 'HG_RATE_LIMIT: 20 announcements a day; try again tomorrow' using errcode = '54000';
  end if;
  insert into horsegpt.barn_announcements (barn_id, sender_id, audience, title, body)
  values (p_barn, v_me, p_audience, btrim(p_title), btrim(p_body)) returning id into v_id;
  select p.slug into v_slug from horsegpt.profiles p where p.id = p_barn;
  for r in select bp.user_id from horsegpt._barn_people(p_barn, p_audience) bp where bp.user_id <> v_me loop
    perform horsegpt.notify(r.user_id, 'messages', 'barn_announcement', left(btrim(p_title), 200), left(btrim(p_body), 300),
      '/barn-announcements?barn=' || p_barn, v_me, 'barn_announcement', v_id);
    v_n := v_n + 1;
  end loop;
  update horsegpt.barn_announcements set sent_count = v_n where id = v_id;
  return v_id;
end $$;

-- Announcements I can read (sent to me, or sent by my barn), newest first.
create or replace function horsegpt.barn_announcements_list(p_barn uuid default null, p_limit int default 50)
returns table (id uuid, barn_id uuid, barn_name text, audience text, title text, body text, sender_id uuid, sender_name text,
               sent_count int, created_at timestamptz, mine boolean)
language sql stable security definer set search_path = '' as $$
  select b.id, b.barn_id, p.name, b.audience, b.title, b.body, b.sender_id, horsegpt.safe_name(b.sender_id),
         case when horsegpt.barn_can_announce(b.barn_id) then b.sent_count end, b.created_at, b.sender_id = (select auth.uid())
  from horsegpt.barn_announcements b join horsegpt.profiles p on p.id = b.barn_id
  where (p_barn is null or b.barn_id = p_barn) and b.hidden_at is null
    and horsegpt.barn_announcement_for_me(b.barn_id, b.audience, b.sender_id)
    and not horsegpt.blocked_either(b.sender_id)
  order by b.created_at desc
  limit greatest(1, least(coalesce(p_limit, 50), 200));
$$;

-- ===========================================================================
-- 4. MEET HORSE PEOPLE (18+ only, off by default, mutual interest before messaging)
-- ===========================================================================
create table horsegpt.meet_profiles (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  about text check (about is null or char_length(about) <= 500),
  looking_for text[] not null default '{riding_buddy}'
    check (cardinality(looking_for) between 1 and 3 and looking_for <@ array['riding_buddy', 'friends', 'dating']::text[]),
  disciplines text check (disciplines is null or char_length(disciplines) <= 120),
  state text check (state is null or state ~ '^[A-Z]{2}$'),
  is_on boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  hidden_at timestamptz,
  hidden_by uuid references auth.users (id) on delete set null
);
create index meet_profiles_on_idx on horsegpt.meet_profiles (state) where is_on and hidden_at is null;
create index meet_profiles_hidden_by_idx on horsegpt.meet_profiles (hidden_by);
create trigger meet_profiles_touch before update on horsegpt.meet_profiles for each row execute function horsegpt.touch_updated_at();

create table horsegpt.meet_choices (
  chooser uuid not null default auth.uid() references auth.users (id) on delete cascade,
  target uuid not null references auth.users (id) on delete cascade,
  choice text not null check (choice in ('interested', 'pass')),
  created_at timestamptz not null default now(),
  primary key (chooser, target),
  constraint meet_choices_not_self check (chooser <> target)
);
create index meet_choices_target_idx on horsegpt.meet_choices (target, choice);
alter table horsegpt.meet_profiles enable row level security;
alter table horsegpt.meet_profiles force row level security;
alter table horsegpt.meet_choices enable row level security;
alter table horsegpt.meet_choices force row level security;

-- The 18+ rule lives here, in the database: no meet profile row can exist or switch on for someone under 18.
create or replace function horsegpt.guard_meet_profile()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- (an admin hiding a card skips the age check, so a frozen account's card can still be hidden)
  if coalesce(current_setting('horsegpt.allow_hide', true), 'off') <> 'on' and not horsegpt.is_adult_account(new.user_id) then
    raise exception 'HG_ADULTS_ONLY: meeting people is for members 18 or older' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' and (new.hidden_at is not null or new.hidden_by is not null) then
    raise exception 'That field cannot be set' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and (new.hidden_at is distinct from old.hidden_at or new.hidden_by is distinct from old.hidden_by)
     and coalesce(current_setting('horsegpt.allow_hide', true), 'off') <> 'on' then
    raise exception 'Only an admin can hide or show this' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger meet_profiles_guard before insert or update on horsegpt.meet_profiles
  for each row execute function horsegpt.guard_meet_profile();

-- Is this member someone the signed-in member may see in Meet? Both adult, both switched on, not hidden, no block.
create or replace function horsegpt.meet_visible(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_adult_account((select auth.uid())) and horsegpt.is_adult_account(p_user)
     and exists (select 1 from horsegpt.meet_profiles me where me.user_id = (select auth.uid()) and me.is_on and me.hidden_at is null)
     and exists (select 1 from horsegpt.meet_profiles t where t.user_id = p_user and t.is_on and t.hidden_at is null)
     and not horsegpt.blocked_either(p_user);
$$;

-- Your own row always; other rows only when meet_visible (adults who both switched on). Admins read all.
create policy meet_profiles_select on horsegpt.meet_profiles for select to authenticated
  using (user_id = (select auth.uid()) or horsegpt.is_admin() or horsegpt.meet_visible(user_id));
create policy meet_profiles_insert on horsegpt.meet_profiles for insert to authenticated
  with check (user_id = (select auth.uid()) and horsegpt.is_member());
create policy meet_profiles_update on horsegpt.meet_profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy meet_profiles_delete on horsegpt.meet_profiles for delete to authenticated
  using (user_id = (select auth.uid()));
-- choices: only your own (nobody can see who passed on them, or who is interested before a match)
create policy meet_choices_select on horsegpt.meet_choices for select to authenticated
  using (chooser = (select auth.uid()));
create policy meet_choices_delete on horsegpt.meet_choices for delete to authenticated
  using (chooser = (select auth.uid()));

-- What the Meet screen should show: 'not_allowed' (under 18 or age unknown: the page shows nothing),
-- 'off' (adult, not switched on) or 'on'.
create or replace function horsegpt.meet_status()
returns table (status text, about text, looking_for text[], disciplines text, state text)
language sql stable security definer set search_path = '' as $$
  select case when not horsegpt.is_adult_account((select auth.uid())) then 'not_allowed'
              when mp.is_on and mp.hidden_at is null then 'on' else 'off' end,
         case when horsegpt.is_adult_account((select auth.uid())) then mp.about end,
         case when horsegpt.is_adult_account((select auth.uid())) then mp.looking_for end,
         case when horsegpt.is_adult_account((select auth.uid())) then mp.disciplines end,
         case when horsegpt.is_adult_account((select auth.uid())) then mp.state end
  from (select 1) one
  left join horsegpt.meet_profiles mp on mp.user_id = (select auth.uid())
  where horsegpt.is_member();
$$;

-- Switch on (with the card details) or off.
create or replace function horsegpt.meet_set(p_on boolean, p_about text default null, p_looking_for text[] default null,
  p_disciplines text default null, p_state text default null)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.is_adult_account(v_me) then
    raise exception 'HG_ADULTS_ONLY: meeting people is for members 18 or older' using errcode = '42501';
  end if;
  insert into horsegpt.meet_profiles (user_id, about, looking_for, disciplines, state, is_on)
  values (v_me, nullif(btrim(coalesce(p_about, '')), ''), coalesce(p_looking_for, '{riding_buddy}'),
          nullif(btrim(coalesce(p_disciplines, '')), ''), nullif(upper(btrim(coalesce(p_state, ''))), ''), coalesce(p_on, false))
  on conflict (user_id) do update set
    about = case when p_about is null then horsegpt.meet_profiles.about else excluded.about end,
    looking_for = case when p_looking_for is null then horsegpt.meet_profiles.looking_for else excluded.looking_for end,
    disciplines = case when p_disciplines is null then horsegpt.meet_profiles.disciplines else excluded.disciplines end,
    state = case when p_state is null then horsegpt.meet_profiles.state else excluded.state end,
    is_on = excluded.is_on;
  return case when coalesce(p_on, false) then 'on' else 'off' end;
end $$;

-- Cards to look at: adults who switched on, not chosen yet, not blocked. Same state first.
create or replace function horsegpt.meet_cards(p_limit int default 20)
returns table (user_id uuid, display_name text, about text, looking_for text[], disciplines text, state text,
               interested_in_me boolean)
language sql stable security definer set search_path = '' as $$
  select t.user_id, horsegpt.display_name(t.user_id), t.about, t.looking_for, t.disciplines, t.state, false
  from horsegpt.meet_profiles t
  where t.user_id <> (select auth.uid()) and horsegpt.meet_visible(t.user_id)
    and not exists (select 1 from horsegpt.meet_choices c where c.chooser = (select auth.uid()) and c.target = t.user_id)
  order by (t.state is not distinct from (select m.state from horsegpt.meet_profiles m where m.user_id = (select auth.uid()))) desc,
           t.updated_at desc
  limit greatest(1, least(coalesce(p_limit, 20), 50));
$$;

-- Interested or pass. Returns 'match' when both are interested (both get a notice), else 'saved'.
create or replace function horsegpt.meet_choose(p_user uuid, p_choice text)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if p_choice not in ('interested', 'pass') then raise exception 'Unknown choice' using errcode = '22023'; end if;
  if not horsegpt.meet_visible(p_user) or p_user = v_me then
    raise exception 'HG_NOT_FOUND: that card is not here' using errcode = '22023';
  end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt.meet_choices c
       where c.chooser = v_me and c.created_at > now() - interval '1 day') >= 200 then
    raise exception 'HG_RATE_LIMIT: 200 a day; try again tomorrow' using errcode = '54000';
  end if;
  insert into horsegpt.meet_choices (chooser, target, choice) values (v_me, p_user, p_choice)
  on conflict (chooser, target) do update set choice = excluded.choice, created_at = now();
  if p_choice = 'interested' and exists (select 1 from horsegpt.meet_choices c
       where c.chooser = p_user and c.target = v_me and c.choice = 'interested') then
    perform horsegpt.notify(p_user, 'messages', 'meet_match', 'You have a new match in Meet', null, '/meet?show=matches', v_me, 'member', v_me);
    perform horsegpt.notify(v_me, 'messages', 'meet_match', 'You have a new match in Meet', null, '/meet?show=matches', p_user, 'member', p_user);
    return 'match';
  end if;
  return 'saved';
end $$;

-- Both said interested (and both still on, adult, not blocked).
create or replace function horsegpt.meet_is_match(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.meet_visible(p_user)
     and exists (select 1 from horsegpt.meet_choices a where a.chooser = (select auth.uid()) and a.target = p_user and a.choice = 'interested')
     and exists (select 1 from horsegpt.meet_choices b where b.chooser = p_user and b.target = (select auth.uid()) and b.choice = 'interested');
$$;

create or replace function horsegpt.meet_matches()
returns table (user_id uuid, display_name text, about text, looking_for text[], state text, matched_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select t.user_id, horsegpt.display_name(t.user_id), t.about, t.looking_for, t.state, greatest(a.created_at, b.created_at)
  from horsegpt.meet_choices a
  join horsegpt.meet_choices b on b.chooser = a.target and b.target = a.chooser and b.choice = 'interested'
  join horsegpt.meet_profiles t on t.user_id = a.target
  where a.chooser = (select auth.uid()) and a.choice = 'interested' and horsegpt.meet_visible(a.target)
  order by 6 desc limit 200;
$$;

-- Open a conversation with a match (only after both said interested). Returns the direct-message thread id.
create or replace function horsegpt.meet_message(p_user uuid)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
begin
  if not horsegpt.meet_is_match(p_user) then
    raise exception 'HG_NOT_MATCHED: you can message once you both tap Interested' using errcode = '42501';
  end if;
  return horsegpt.dm_open(p_user);
end $$;

-- ===========================================================================
-- 5. FAN JUDGING AND FANTASY (points only; no money, no prizes)
-- ===========================================================================
-- Mirrors the results read rule (results_select) for use inside the functions below.
create or replace function horsegpt.result_visible(p_result uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and exists (
    select 1 from horsegpt.results r where r.id = p_result and (
      horsegpt.can_run_event(r.event_id)
      or (r.status in ('unofficial', 'official', 'corrected')
          and horsegpt.result_public_ok(r.id, r.event_id, r.class_id, r.data_source_id, r.rider_profile_id, r.rider_opt_in,
                                        r.rider_name, r.horse_name, r.animal_id, r.registry_horse_id))));
$$;

create table horsegpt.fan_scores (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  result_id uuid not null references horsegpt.results (id) on delete cascade,
  class_id uuid not null references horsegpt.classes (id) on delete cascade,
  score numeric(6,2) not null check (score >= 0 and score <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, result_id)
);
create index fan_scores_result_idx on horsegpt.fan_scores (result_id);
create index fan_scores_class_idx on horsegpt.fan_scores (class_id);
create trigger fan_scores_touch before update on horsegpt.fan_scores for each row execute function horsegpt.touch_updated_at();
alter table horsegpt.fan_scores enable row level security;
alter table horsegpt.fan_scores force row level security;
create policy fan_scores_select on horsegpt.fan_scores for select to authenticated using (user_id = (select auth.uid()));
create policy fan_scores_delete on horsegpt.fan_scores for delete to authenticated using (user_id = (select auth.uid()));

create table horsegpt.fantasy_picks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  horse_name text not null check (char_length(btrim(horse_name)) between 1 and 120),
  rider_name text check (rider_name is null or char_length(rider_name) <= 120),
  pick_key text not null check (char_length(pick_key) between 1 and 250),
  created_at timestamptz not null default now(),
  unique (user_id, event_id, pick_key)
);
create index fantasy_picks_event_idx on horsegpt.fantasy_picks (event_id, user_id);
alter table horsegpt.fantasy_picks enable row level security;
alter table horsegpt.fantasy_picks force row level security;
create policy fantasy_picks_select on horsegpt.fantasy_picks for select to authenticated using (user_id = (select auth.uid()));
create policy fantasy_picks_delete on horsegpt.fantasy_picks for delete to authenticated
  using (user_id = (select auth.uid())
         and exists (select 1 from horsegpt.events e where e.id = event_id and e.starts_on > current_date
                     and e.status in ('published', 'draft')));

-- Same rule as lib/groups-core.ts fantasyPoints(): 1st = 10 points down to 10th = 1; placed lower = 1;
-- no place or no time = 0.
create or replace function horsegpt.fantasy_points(p_place int, p_no_time text)
returns int language sql immutable set search_path = '' as $$
  select case when p_no_time is not null or p_place is null or p_place < 1 then 0
              when p_place <= 10 then 11 - p_place else 1 end;
$$;

create or replace function horsegpt.pick_key(p_horse text, p_rider text)
returns text language sql immutable set search_path = '' as $$
  select lower(regexp_replace(btrim(coalesce(p_horse, '')), '\s+', ' ', 'g')) || '|' ||
         lower(regexp_replace(btrim(coalesce(p_rider, '')), '\s+', ' ', 'g'));
$$;

-- Events for the fan screens: visible, not drafts, from 30 days back to 90 days ahead.
create or replace function horsegpt.fan_events(p_limit int default 40)
returns table (id uuid, name text, slug text, starts_on date, ends_on date, city text, state text, status text,
               picks_open boolean, my_picks int, results_in int)
language sql stable security definer set search_path = '' as $$
  select e.id, e.name, e.slug, e.starts_on, e.ends_on, e.city, e.state, e.status,
         e.starts_on > current_date and e.status = 'published',
         (select count(*)::int from horsegpt.fantasy_picks f where f.event_id = e.id and f.user_id = (select auth.uid())),
         (select count(*)::int from horsegpt.results r where r.event_id = e.id and r.status in ('official', 'corrected')
            and horsegpt.result_visible(r.id))
  from horsegpt.events e
  where e.status <> 'draft' and e.status <> 'cancelled' and horsegpt.can_view_event(e.id)
    and e.starts_on between current_date - 30 and current_date + 90
  order by abs(e.starts_on - current_date), e.starts_on
  limit greatest(1, least(coalesce(p_limit, 40), 100));
$$;

-- Horse-and-rider pairs to pick from: the event's entries in classes shown on HorseGPT (rider page privacy and
-- suppressions respected), plus any visible results.
create or replace function horsegpt.fantasy_field(p_event uuid)
returns table (horse_name text, rider_name text, pick_key text, classes text, picked boolean)
language sql stable security definer set search_path = '' as $$
  with pool as (
    select en.horse_name h, en.rider_name rd, c.name cn
    from horsegpt.entries en join horsegpt.classes c on c.id = en.class_id
    where en.event_id = p_event and en.status not in ('scratched', 'cancelled') and en.horse_name is not null
      and c.show_on_horsegpt and c.revoked_at is null and horsegpt.rider_visible(en.rider_profile_id)
      and not horsegpt.is_suppressed('horse_name', en.horse_name) and not horsegpt.is_suppressed('rider_name', en.rider_name)
      and not horsegpt.is_suppressed('rider_profile', en.rider_profile_id::text)
    union all
    select r.horse_name, r.rider_name, c.name
    from horsegpt.results r join horsegpt.classes c on c.id = r.class_id
    where r.event_id = p_event and r.horse_name is not null and horsegpt.result_visible(r.id)),
  grouped as (
    select min(p.h) h, min(p.rd) rd, horsegpt.pick_key(p.h, p.rd) k, string_agg(distinct p.cn, ', ') cls
    from pool p
    where horsegpt.can_view_event(p_event)
    group by horsegpt.pick_key(p.h, p.rd))
  select g.h, g.rd, g.k, g.cls,
         exists (select 1 from horsegpt.fantasy_picks f where f.event_id = p_event and f.user_id = (select auth.uid())
                 and f.pick_key = g.k)
  from grouped g
  order by g.h
  limit 500;
$$;

-- Pick (or un-pick) a pair. Up to 5 per event, only before the event starts.
create or replace function horsegpt.fantasy_pick(p_event uuid, p_horse text, p_rider text default null, p_remove boolean default false)
returns int language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); e horsegpt.events%rowtype; v_key text := horsegpt.pick_key(p_horse, p_rider); v_n int;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into e from horsegpt.events where id = p_event;
  if not found or not horsegpt.can_view_event(p_event) then raise exception 'HG_NOT_FOUND: that event is not here' using errcode = '22023'; end if;
  if e.starts_on <= current_date or e.status <> 'published' then
    raise exception 'HG_PICKS_CLOSED: picks close when the event starts' using errcode = '22023';
  end if;
  if p_remove then
    delete from horsegpt.fantasy_picks f where f.user_id = v_me and f.event_id = p_event and f.pick_key = v_key;
  else
    if not exists (select 1 from horsegpt.fantasy_field(p_event) ff where ff.pick_key = v_key) then
      raise exception 'HG_NOT_IN_FIELD: pick a horse and rider entered in this event' using errcode = '22023';
    end if;
    if (select count(*) from horsegpt.fantasy_picks f where f.user_id = v_me and f.event_id = p_event) >= 5
       and not exists (select 1 from horsegpt.fantasy_picks f where f.user_id = v_me and f.event_id = p_event and f.pick_key = v_key) then
      raise exception 'HG_PICKS_FULL: you can pick up to 5; take one off first' using errcode = '22023';
    end if;
    insert into horsegpt.fantasy_picks (user_id, event_id, horse_name, rider_name, pick_key)
    values (v_me, p_event, btrim(p_horse), nullif(btrim(coalesce(p_rider, '')), ''), v_key)
    on conflict (user_id, event_id, pick_key) do nothing;
  end if;
  select count(*)::int into v_n from horsegpt.fantasy_picks f where f.user_id = v_me and f.event_id = p_event;
  return v_n;
end $$;

-- Points for one player's picks at one event (official/corrected visible results only).
create or replace function horsegpt._fantasy_total(p_user uuid, p_event uuid)
returns int language sql stable security definer set search_path = '' as $$
  select coalesce(sum(horsegpt.fantasy_points(r.place, r.no_time_code)), 0)::int
  from horsegpt.fantasy_picks f
  join horsegpt.results r on r.event_id = f.event_id and horsegpt.pick_key(r.horse_name, r.rider_name) = f.pick_key
  where f.user_id = p_user and f.event_id = p_event and r.status in ('official', 'corrected') and horsegpt.result_visible(r.id);
$$;

-- My picks with points so far.
create or replace function horsegpt.fantasy_my_picks(p_event uuid)
returns table (horse_name text, rider_name text, pick_key text, points int, runs int)
language sql stable security definer set search_path = '' as $$
  select f.horse_name, f.rider_name, f.pick_key,
         coalesce((select sum(horsegpt.fantasy_points(r.place, r.no_time_code))::int from horsegpt.results r
                   where r.event_id = f.event_id and horsegpt.pick_key(r.horse_name, r.rider_name) = f.pick_key
                     and r.status in ('official', 'corrected') and horsegpt.result_visible(r.id)), 0),
         (select count(*)::int from horsegpt.results r
           where r.event_id = f.event_id and horsegpt.pick_key(r.horse_name, r.rider_name) = f.pick_key
             and r.status in ('official', 'corrected') and horsegpt.result_visible(r.id))
  from horsegpt.fantasy_picks f
  where f.user_id = (select auth.uid()) and f.event_id = p_event
  order by f.created_at;
$$;

-- Leaderboard for one event: rank, name (young players as initials), points. Blocked players left out.
create or replace function horsegpt.fantasy_leaderboard(p_event uuid, p_limit int default 100)
returns table (place int, display_name text, points int, picks int, is_me boolean)
language sql stable security definer set search_path = '' as $$
  with players as (
    select f.user_id, count(*)::int n from horsegpt.fantasy_picks f
    where f.event_id = p_event and horsegpt.can_view_event(p_event) and horsegpt.account_active(f.user_id)
      and not horsegpt.blocked_either(f.user_id)
    group by f.user_id),
  scored as (select p.user_id, p.n, horsegpt._fantasy_total(p.user_id, p_event) pts from players p)
  select (rank() over (order by s.pts desc))::int, horsegpt.safe_name(s.user_id), s.pts, s.n, s.user_id = (select auth.uid())
  from scored s
  order by s.pts desc, s.user_id = (select auth.uid()) desc
  limit greatest(1, least(coalesce(p_limit, 100), 500));
$$;

-- Fan judging: classes with runs at one event.
create or replace function horsegpt.fan_classes(p_event uuid)
returns table (class_id uuid, name text, discipline text, runs int, scored_by_me int, official_posted int)
language sql stable security definer set search_path = '' as $$
  select c.id, c.name, c.discipline,
         (select count(*)::int from horsegpt.results r where r.class_id = c.id and horsegpt.result_visible(r.id)),
         (select count(*)::int from horsegpt.fan_scores s where s.class_id = c.id and s.user_id = (select auth.uid())),
         (select count(*)::int from horsegpt.results r where r.class_id = c.id and r.status in ('official', 'corrected')
            and r.score is not null and horsegpt.result_visible(r.id))
  from horsegpt.classes c
  where c.event_id = p_event and horsegpt.can_view_event(p_event) and c.show_on_horsegpt and c.revoked_at is null
  order by c.sort, c.name;
$$;

-- Score a run along with the judges (one score per run per member; change it until the official score posts).
create or replace function horsegpt.fan_score_set(p_result uuid, p_score numeric)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); r horsegpt.results%rowtype;
begin
  if not horsegpt.result_visible(p_result) then raise exception 'HG_NOT_FOUND: that run is not here' using errcode = '22023'; end if;
  select * into r from horsegpt.results where id = p_result;
  if r.status in ('official', 'corrected') and r.score is not null
     and exists (select 1 from horsegpt.fan_scores s where s.user_id = v_me and s.result_id = p_result) then
    raise exception 'HG_LOCKED: the official score is posted; your score is locked' using errcode = '22023';
  end if;
  if p_score is null or p_score < 0 or p_score > 1000 then raise exception 'HG_BAD_SCORE: enter a score from 0 to 1000' using errcode = '22023'; end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt.fan_scores s
       where s.user_id = v_me and s.updated_at > now() - interval '1 day') >= 500 then
    raise exception 'HG_RATE_LIMIT: 500 a day; try again tomorrow' using errcode = '54000';
  end if;
  insert into horsegpt.fan_scores (user_id, result_id, class_id, score) values (v_me, p_result, r.class_id, round(p_score, 2))
  on conflict (user_id, result_id) do update set score = excluded.score;
end $$;

-- The runs of one class with my score, the official score (once posted) and the fan average (3 or more fans).
create or replace function horsegpt.fan_class_board(p_class uuid)
returns table (result_id uuid, run_order int, horse_name text, rider_name text, my_score numeric, official_score numeric,
               official boolean, fan_avg numeric, fans int, place int)
language sql stable security definer set search_path = '' as $$
  select r.id, r.run_order, r.horse_name, r.rider_name,
         (select s.score from horsegpt.fan_scores s where s.result_id = r.id and s.user_id = (select auth.uid())),
         case when r.status in ('official', 'corrected') then r.score end,
         r.status in ('official', 'corrected') and r.score is not null,
         case when (select count(*) from horsegpt.fan_scores s where s.result_id = r.id) >= 3
              then (select round(avg(s.score), 2) from horsegpt.fan_scores s where s.result_id = r.id) end,
         (select count(*)::int from horsegpt.fan_scores s where s.result_id = r.id),
         case when r.status in ('official', 'corrected') then r.place end
  from horsegpt.results r
  where r.class_id = p_class and horsegpt.result_visible(r.id)
  order by r.run_order nulls last, r.place nulls last, r.horse_name
  limit 500;
$$;

-- ===========================================================================
-- 6. REPORTS: groups, group posts, group chat messages and meet cards too
--    (redefined from their LAST definition in 20261216140000_horsegpt_profiles_social.sql; same signatures)
-- ===========================================================================
alter table horsegpt.reports drop constraint if exists reports_target_kind_check;
alter table horsegpt.reports add constraint reports_target_kind_check
  check (target_kind in ('profile', 'animal', 'member', 'post', 'comment', 'message',
                         'group', 'group_post', 'group_message', 'meet_profile', 'barn_announcement'));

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
  elsif p_kind = 'group' then
    select g.owner_id into v_owner from horsegpt.groups g where g.id = p_id and horsegpt.group_visible(g.id);
  elsif p_kind = 'group_post' then
    select p.author into v_owner from horsegpt.group_posts p where p.id = p_id and horsegpt.in_group(p.group_id);
  elsif p_kind = 'group_message' then
    select horsegpt.user_of_link(d.sender_link) into v_owner from horsegpt_lockbox.group_messages d
    where d.id = p_id and horsegpt.in_group(d.group_id);
  elsif p_kind = 'meet_profile' then
    select mp.user_id into v_owner from horsegpt.meet_profiles mp where mp.user_id = p_id and horsegpt.meet_visible(mp.user_id);
  elsif p_kind = 'barn_announcement' then
    select b.sender_id into v_owner from horsegpt.barn_announcements b
    where b.id = p_id and horsegpt.barn_announcement_for_me(b.barn_id, b.audience, b.sender_id);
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
             when 'group' then (select 'Group: ' || g.name from horsegpt.groups g where g.id = r.target_id)
             when 'group_post' then (select 'Group post: ' || left(coalesce(gp.body, '[ride card]'), 60) from horsegpt.group_posts gp where gp.id = r.target_id)
             when 'group_message' then (select 'Group chat: ' || left(gm.body, 60) from horsegpt_lockbox.group_messages gm where gm.id = r.target_id)
             when 'meet_profile' then (select 'Meet card: ' || left(coalesce(mp.about, '(no about text)'), 60) from horsegpt.meet_profiles mp where mp.user_id = r.target_id)
             when 'barn_announcement' then (select 'Announcement: ' || ba.title from horsegpt.barn_announcements ba where ba.id = r.target_id)
             else (select ta.first_name || ' ' || ta.last_name from horsegpt.accounts ta where ta.user_id = r.target_id) end,
             'Removed'),
           case r.target_kind
             when 'profile' then (select '/profiles/' || p.slug from horsegpt.profiles p where p.id = r.target_id)
             when 'animal' then (select '/profiles/' || p.slug from horsegpt.animals an
                                 join horsegpt.profiles p on p.id = an.farm_id where an.id = r.target_id)
             when 'post' then '/posts/' || r.target_id
             when 'comment' then (select '/posts/' || pc.post_id from horsegpt.post_comments pc where pc.id = r.target_id)
             when 'message' then '/admin/reports/' || r.id
             when 'group' then (select '/groups/' || g.slug from horsegpt.groups g where g.id = r.target_id)
             when 'group_post' then (select '/groups/' || g.slug from horsegpt.group_posts gp join horsegpt.groups g on g.id = gp.group_id where gp.id = r.target_id)
             when 'group_message' then '/admin/reports/' || r.id
             when 'meet_profile' then '/admin/reports/' || r.id
             when 'barn_announcement' then '/admin/reports/' || r.id
             else (select '/members/' || ta.member_no from horsegpt.accounts ta where ta.user_id = r.target_id) end,
           case r.target_kind
             when 'profile' then (select p.hidden_at is not null from horsegpt.profiles p where p.id = r.target_id)
             when 'animal' then (select an.hidden_at is not null from horsegpt.animals an where an.id = r.target_id)
             when 'post' then (select po.hidden_at is not null from horsegpt.posts po where po.id = r.target_id)
             when 'comment' then (select pc.hidden_at is not null from horsegpt.post_comments pc where pc.id = r.target_id)
             when 'message' then (select d.hidden_at is not null from horsegpt_lockbox.dm_messages d where d.id = r.target_id)
             when 'group' then (select g.hidden_at is not null from horsegpt.groups g where g.id = r.target_id)
             when 'group_post' then (select gp.hidden_at is not null from horsegpt.group_posts gp where gp.id = r.target_id)
             when 'group_message' then (select gm.hidden_at is not null from horsegpt_lockbox.group_messages gm where gm.id = r.target_id)
             when 'meet_profile' then (select mp.hidden_at is not null from horsegpt.meet_profiles mp where mp.user_id = r.target_id)
             when 'barn_announcement' then (select ba.hidden_at is not null from horsegpt.barn_announcements ba where ba.id = r.target_id)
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
    elsif r.target_kind = 'group' then
      update horsegpt.groups set hidden_at = now(), hidden_by = v_me where id = r.target_id and hidden_at is null;
    elsif r.target_kind = 'group_post' then
      update horsegpt.group_posts set hidden_at = now(), hidden_by = v_me where id = r.target_id and hidden_at is null;
    elsif r.target_kind = 'group_message' then
      update horsegpt_lockbox.group_messages set hidden_at = now(), hidden_by = v_me where id = r.target_id and hidden_at is null;
    elsif r.target_kind = 'meet_profile' then
      update horsegpt.meet_profiles set hidden_at = now(), hidden_by = v_me where user_id = r.target_id and hidden_at is null;
    elsif r.target_kind = 'barn_announcement' then
      update horsegpt.barn_announcements set hidden_at = now(), hidden_by = v_me where id = r.target_id and hidden_at is null;
    else
      update horsegpt.profiles set hidden_at = now(), hidden_by = v_me where owner_id = r.target_id and hidden_at is null;
      update horsegpt.animals set hidden_at = now(), hidden_by = v_me where owner_id = r.target_id and hidden_at is null;
      update horsegpt.posts set hidden_at = now(), hidden_by = v_me where author = r.target_id and hidden_at is null;
      update horsegpt.post_comments set hidden_at = now(), hidden_by = v_me where author = r.target_id and hidden_at is null;
      update horsegpt.group_posts set hidden_at = now(), hidden_by = v_me where author = r.target_id and hidden_at is null;
      update horsegpt.meet_profiles set hidden_at = now(), hidden_by = v_me where user_id = r.target_id and hidden_at is null;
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

-- Admin: read one reported group chat message, meet card or announcement (only ones that were reported).
create or replace function horsegpt.admin_reported_group_item(p_report uuid)
returns table (kind text, author uuid, author_name text, body text, created_at timestamptz, hidden boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can read reported items' using errcode = '42501'; end if;
  return query
    select r.target_kind, coalesce(horsegpt.user_of_link(gm.sender_link), mp.user_id, ba.sender_id),
           horsegpt.display_name(coalesce(horsegpt.user_of_link(gm.sender_link), mp.user_id, ba.sender_id)),
           coalesce(gm.body, mp.about, ba.title || E'\n' || ba.body),
           coalesce(gm.created_at, mp.updated_at, ba.created_at),
           coalesce(gm.hidden_at, mp.hidden_at, ba.hidden_at) is not null
    from horsegpt.reports r
    left join horsegpt_lockbox.group_messages gm on r.target_kind = 'group_message' and gm.id = r.target_id
    left join horsegpt.meet_profiles mp on r.target_kind = 'meet_profile' and mp.user_id = r.target_id
    left join horsegpt.barn_announcements ba on r.target_kind = 'barn_announcement' and ba.id = r.target_id
    where r.id = p_report and r.target_kind in ('group_message', 'meet_profile', 'barn_announcement');
end $$;

-- Hiding is admin-only on the new tables too (hidden_at / hidden_by can't be set by members).
create or replace function horsegpt.guard_wave5_hidden()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.hidden_at is not null or new.hidden_by is not null then
      raise exception 'That field cannot be set' using errcode = '42501';
    end if;
  elsif (new.hidden_at is distinct from old.hidden_at or new.hidden_by is distinct from old.hidden_by)
        and coalesce(current_setting('horsegpt.allow_hide', true), 'off') <> 'on' then
    raise exception 'Only an admin can hide or show this' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger groups_guard before insert or update on horsegpt.groups
  for each row execute function horsegpt.guard_wave5_hidden();
create trigger group_posts_guard before insert or update on horsegpt.group_posts
  for each row execute function horsegpt.guard_wave5_hidden();
create trigger group_messages_guard before insert or update on horsegpt_lockbox.group_messages
  for each row execute function horsegpt.guard_wave5_hidden();
create trigger barn_announcements_guard before insert or update on horsegpt.barn_announcements
  for each row execute function horsegpt.guard_wave5_hidden();

-- ===========================================================================
-- 7. GRANTS (row-level security still decides rows). anon gets nothing.
-- ===========================================================================
grant select, delete on horsegpt.groups to authenticated;
grant select on horsegpt.group_members to authenticated;
grant select, delete on horsegpt.group_posts to authenticated;
grant select, delete on horsegpt.barn_announcements to authenticated;
grant select, insert (about, looking_for, disciplines, state, is_on), update (about, looking_for, disciplines, state, is_on),
  delete on horsegpt.meet_profiles to authenticated;
grant select, delete on horsegpt.meet_choices to authenticated;
grant select, delete on horsegpt.fan_scores to authenticated;
grant select, delete on horsegpt.fantasy_picks to authenticated;
grant all on horsegpt.groups, horsegpt.group_members, horsegpt.group_posts, horsegpt.barn_announcements,
  horsegpt.meet_profiles, horsegpt.meet_choices, horsegpt.fan_scores, horsegpt.fantasy_picks to service_role;

do $$
declare
  v_mine text[] := array[
    'safe_name', 'is_adult_account', 'group_role', 'in_group', 'group_admin', 'group_visible', 'group_slug_for',
    'group_create', 'group_update', 'group_page', 'my_groups', 'group_search', 'group_join', 'group_answer_request',
    'group_invite', 'group_invite_owners', 'group_leave', 'group_set_member', 'group_member_list', 'group_post_add',
    'group_post_list', 'group_post_delete', 'group_chat_send', 'group_chat_messages', 'group_chat_mark_read',
    'group_chat_delete', 'ride_stats', 'my_recent_rides', 'ride_card', 'ride_share', 'ride_stats_share',
    '_barn_people', 'barn_can_announce', 'barn_announcement_for_me', 'my_announce_barns', 'barn_announce',
    'barn_announcements_list', 'guard_meet_profile', 'meet_visible', 'meet_status', 'meet_set', 'meet_cards',
    'meet_choose', 'meet_is_match', 'meet_matches', 'meet_message', 'result_visible', 'fantasy_points', 'pick_key',
    'fan_events', 'fantasy_field', 'fantasy_pick', '_fantasy_total', 'fantasy_my_picks', 'fantasy_leaderboard',
    'fan_classes', 'fan_score_set', 'fan_class_board', 'report_item', 'admin_reports', 'admin_resolve_report',
    'admin_reported_group_item', 'guard_wave5_hidden'];
  v_internal text[] := array['_barn_people', 'group_slug_for', '_fantasy_total', 'guard_meet_profile', 'guard_wave5_hidden'];
  r record;
begin
  for r in select p.oid::regprocedure as f, p.proname from pg_proc p
           where p.pronamespace = 'horsegpt'::regnamespace and p.proname = any (v_mine) loop
    execute format('revoke all on function %s from public, anon', r.f);
    if r.proname = any (v_internal) then
      execute format('revoke all on function %s from authenticated', r.f);
    else
      execute format('grant execute on function %s to authenticated', r.f);
    end if;
    if exists (select 1 from pg_roles where rolname = 'service_role') then
      execute format('grant execute on function %s to service_role', r.f);
    end if;
  end loop;
end $$;

-- ===========================================================================
-- 8. SAFETY EPILOGUE: every table this file creates has row-level security on (and forced), and anon has nothing.
-- ===========================================================================
do $$
declare t text;
begin
  foreach t in array array['horsegpt.groups', 'horsegpt.group_members', 'horsegpt.group_posts',
    'horsegpt_lockbox.group_messages', 'horsegpt.barn_announcements', 'horsegpt.meet_profiles', 'horsegpt.meet_choices',
    'horsegpt.fan_scores', 'horsegpt.fantasy_picks'] loop
    execute format('alter table %s enable row level security', t);
    execute format('alter table %s force row level security', t);
    execute format('revoke all on table %s from anon', t);
  end loop;
  revoke all on table horsegpt_lockbox.group_messages from authenticated;
end $$;
