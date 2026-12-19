-- Corral W12 (Phase 3 Track A): set once, not per post.
--   SO-12  A member's own default post audience and "share my contact when I follow" (social_member_prefs).
--          With no row, the Admin Studio default (social_audience_defaults 'post', share setting) is used.
--   C19    Field visibility reads the new per-field levels first (public / members / followers / owner), then the old
--          field_privacy row (members / connections / only_me), then the Admin default for a member's page (Public).
--          The old table stays as it is; its check can't take 'public' without a constraint swap.
--   SO-16  Hide from my circle: a hidden person no longer sees the member's Followers-only posts. Nothing else changes.
-- Additive only: one new table, new functions, one trigger, one restrictive policy, new bodies for field_visible,
-- member_field_visible and member_profile (same signatures). Undo: supabase/undo/UNDO_20261219110200_*.sql.

create table horsegpt.social_member_prefs (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  post_audience text check (post_audience in ('everyone', 'followers', 'only_me')),
  share_on_follow boolean,
  updated_at timestamptz not null default now()
);
alter table horsegpt.social_member_prefs owner to postgres;
alter table horsegpt.social_member_prefs enable row level security;
alter table horsegpt.social_member_prefs force row level security;
revoke all on horsegpt.social_member_prefs from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.social_member_prefs to authenticated;
grant all on horsegpt.social_member_prefs to service_role;
create policy social_member_prefs_own on horsegpt.social_member_prefs for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- The composer's starting audience for the caller: their own pick, else the Admin default mapped to a post audience.
create function horsegpt.my_post_audience() returns text
  language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select p.post_audience from horsegpt.social_member_prefs p where p.user_id = (select auth.uid())),
    case horsegpt.social_audience_default('post') when 'followers' then 'followers' when 'owner' then 'only_me' else 'everyone' end);
$$;
alter function horsegpt.my_post_audience() owner to postgres;
revoke all on function horsegpt.my_post_audience() from public, anon;
grant execute on function horsegpt.my_post_audience() to authenticated;

-- A new follow takes the follower's own "share my contact" pick when they set one. Do-not-contact always wins.
create function horsegpt.follows_member_share() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare v_pref boolean;
begin
  select p.share_on_follow into v_pref from horsegpt.social_member_prefs p where p.user_id = new.follower;
  if v_pref is not null then new.share_contact := v_pref; end if;
  if exists (select 1 from horsegpt.contact_optouts o where o.user_id = new.follower and o.all_businesses) then
    new.share_contact := false;
  end if;
  if not new.share_contact then new.text_opt_in := false; end if;
  return new;
end $$;
alter function horsegpt.follows_member_share() owner to postgres;
create trigger follows_member_share before insert on horsegpt.follows
  for each row execute function horsegpt.follows_member_share();

-- One rule for every member field. Owner, admins and a linked parent always see it.
create or replace function horsegpt.field_visible(p_user uuid, p_field text) returns boolean
  language sql stable security definer set search_path = '' as $$
  with me as (select (select auth.uid()) as uid),
       lvl as (select coalesce(
                 (select s.level from horsegpt.social_field_settings s where s.user_id = p_user and s.field_key = p_field),
                 (select case fp.audience when 'only_me' then 'owner' else fp.audience end
                    from horsegpt.field_privacy fp where fp.user_id = p_user and fp.field = p_field),
                 horsegpt.social_audience_default('person_page')) as level)
  select p_user = me.uid or horsegpt.is_admin() or horsegpt.social_is_parent_of(p_user)
      or case lvl.level
           when 'public' then true
           when 'members' then me.uid is not null
           when 'followers' then exists (select 1 from horsegpt.follows f where f.follower = me.uid and f.target_kind = 'member' and f.target_id = p_user)
           when 'connections' then horsegpt.is_connected(me.uid, p_user)
           else false end
  from me, lvl;
$$;

create or replace function horsegpt.member_field_visible(p_owner uuid, p_field text) returns boolean
  language sql stable security definer set search_path = '' as $$
  select horsegpt.field_visible(p_owner, p_field);
$$;

-- Same columns as before; place, roles, photo and follower counts now follow the member's field picks.
create or replace function horsegpt.member_profile(p_user uuid)
  returns table (user_id uuid, member_no bigint, display_name text, competes_as text, roles text[], city text,
                 residence_state text, photo_path text, member_since timestamptz, is_minor boolean, followers integer,
                 following integer, i_follow boolean, connected boolean)
  language sql stable security definer set search_path = '' as $$
  select c.user_id, c.member_no, c.display_name,
         case when horsegpt.field_visible(a.user_id, 'competes_as') then a.competes_as end,
         case when horsegpt.field_visible(a.user_id, 'roles') then c.roles end,
         case when horsegpt.field_visible(a.user_id, 'city') then c.city end,
         case when horsegpt.field_visible(a.user_id, 'residence_state') then c.residence_state end,
         case when horsegpt.field_visible(a.user_id, 'photo') then c.photo_path end,
         a.created_at, a.adult_on > current_date,
         case when horsegpt.field_visible(a.user_id, 'follower_list') then
           (select count(*)::int from horsegpt.follows f where f.target_kind = 'member' and f.target_id = a.user_id and not f.is_private) end,
         case when horsegpt.field_visible(a.user_id, 'follower_list') then
           (select count(*)::int from horsegpt.follows f where f.follower = a.user_id and not f.is_private) end,
         horsegpt.follows_member((select auth.uid()), a.user_id),
         horsegpt.is_connected((select auth.uid()), a.user_id)
  from horsegpt.member_card(p_user) c join horsegpt.accounts a on a.user_id = c.user_id
  where not horsegpt.blocked_by_me(p_user);
$$;

-- SO-16. Did p_author hide the caller from their circle?
create function horsegpt.circle_hidden_from(p_author uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.circle_hides h where h.user_id = p_author and h.hidden_user_id = (select auth.uid()));
$$;
alter function horsegpt.circle_hidden_from(uuid) owner to postgres;
revoke all on function horsegpt.circle_hidden_from(uuid) from public, anon;
grant execute on function horsegpt.circle_hidden_from(uuid) to authenticated;

create policy posts_circle_hide on horsegpt.posts as restrictive for select to authenticated
  using (audience <> 'followers' or not horsegpt.circle_hidden_from(author));

-- The member's hidden list with names, for Corral settings.
create function horsegpt.my_circle_hides()
  returns table (user_id uuid, name text, hidden_at timestamptz)
  language sql stable security definer set search_path = '' as $$
  select h.hidden_user_id, horsegpt.display_name(h.hidden_user_id), h.created_at
  from horsegpt.circle_hides h where h.user_id = (select auth.uid())
  order by h.created_at desc;
$$;
alter function horsegpt.my_circle_hides() owner to postgres;
revoke all on function horsegpt.my_circle_hides() from public, anon;
grant execute on function horsegpt.my_circle_hides() to authenticated;
