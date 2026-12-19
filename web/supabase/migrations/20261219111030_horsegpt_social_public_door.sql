-- Corral W22 (Phase 3 Track A), S11 / C24: the public door. Signed-out visitors see public people, pages, groups and
--   posts, like Facebook, through four read-only views. Only what is Public shows: a person's fields only at level
--   Public, posts only at "everyone", pages and groups only at audience public. Never phone, email, Meet or lockbox
--   data. Minors, closed accounts and test accounts never show. Admin switch social_public_door turns it all off.
-- Additive only. Undo: supabase/undo/UNDO_20261219111030_*.sql.

-- Is this field of this person at level Public? (Same order as field_visible: own pick, old pick, Admin default.)
create function horsegpt.social_field_public(p_user uuid, p_field text) returns boolean
  language sql stable security definer set search_path = '' as $$
  select coalesce(
           (select s.level from horsegpt.social_field_settings s where s.user_id = p_user and s.field_key = p_field),
           (select case fp.audience when 'only_me' then 'owner' else fp.audience end
              from horsegpt.field_privacy fp where fp.user_id = p_user and fp.field = p_field),
           horsegpt.social_audience_default('person_page')) = 'public';
$$;
alter function horsegpt.social_field_public(uuid, text) owner to postgres;
revoke all on function horsegpt.social_field_public(uuid, text) from public;
-- Views run their functions as the visitor, so visitors may call these two yes/no checks (they reveal only what is Public).
grant execute on function horsegpt.social_field_public(uuid, text) to anon, authenticated;

-- Posts have no "members only" value (widening the check would need a DROP), so a new column carries it: when the
-- Admin default for posts is Members, a member who never picked their own default posts members-only (not at the
-- door). A member's own pick, or the Public default, leaves posts Public.
create function horsegpt.social_post_members_only_default() returns boolean
  language sql stable security definer set search_path = '' as $$
  select horsegpt.social_audience_default('post') = 'members'
     and not exists (select 1 from horsegpt.social_member_prefs m where m.user_id = (select auth.uid()) and m.post_audience is not null);
$$;
alter function horsegpt.social_post_members_only_default() owner to postgres;
-- Added with a constant default first so the table is not rewritten (the pipeline refuses rewrites); posts that
-- already exist were public and stay public. New posts then take the Admin default through the function.
alter table horsegpt.posts add column members_only boolean not null default false;
alter table horsegpt.posts alter column members_only set default horsegpt.social_post_members_only_default();
-- Post state (used by W30 rich posts, defined here so the public view can honor it): drafts and archived posts and
-- deleted ones (kept for the restore window) never show to visitors.
alter table horsegpt.posts add column status text not null default 'live' check (status in ('draft', 'live', 'archived'));
alter table horsegpt.posts add column deleted_at timestamptz;
-- Friends-only and list-only posts (Corral W32 adds the list table and its link) never reach the public door.
alter table horsegpt.posts add column friends_only boolean not null default false;
alter table horsegpt.posts add column share_list uuid;

-- Adults with an active, non-test account and a public address.
create function horsegpt.social_door_person(p_user uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select horsegpt.social_switch_on('social_public_door') and horsegpt.public_owner_ok(p_user)
     and exists (select 1 from horsegpt.accounts a where a.user_id = p_user and a.public_handle is not null and not a.is_test);
$$;
alter function horsegpt.social_door_person(uuid) owner to postgres;
revoke all on function horsegpt.social_door_person(uuid) from public;
grant execute on function horsegpt.social_door_person(uuid) to anon, authenticated;

create view horsegpt.public_people_v with (security_barrier) as
  select a.public_handle as handle,
         case a.name_display when 'full' then a.first_name || ' ' || a.last_name when 'first_only' then a.first_name
              else a.first_name || ' ' || left(a.last_name, 1) || '.' end as display_name,
         case when horsegpt.social_field_public(a.user_id, 'competes_as') then a.competes_as end as competes_as,
         case when horsegpt.social_field_public(a.user_id, 'roles') then a.roles else '{}'::text[] end as roles,
         case when horsegpt.social_field_public(a.user_id, 'city') then a.city end as city,
         case when horsegpt.social_field_public(a.user_id, 'residence_state') then a.residence_state end as residence_state,
         case when horsegpt.social_field_public(a.user_id, 'photo') then a.photo_path end as photo_path,
         a.created_at as member_since
  from horsegpt.accounts a
  where horsegpt.social_door_person(a.user_id);

create view horsegpt.public_posts_v with (security_barrier) as
  select p.id, a.public_handle as author_handle,
         case a.name_display when 'full' then a.first_name || ' ' || a.last_name when 'first_only' then a.first_name
              else a.first_name || ' ' || left(a.last_name, 1) || '.' end as author_name,
         p.body, p.media, p.created_at
  from horsegpt.posts p join horsegpt.accounts a on a.user_id = p.author
  where p.audience = 'everyone' and not p.members_only and p.status = 'live' and p.deleted_at is null and not p.friends_only and p.share_list is null and p.hidden_at is null and p.team_profile_id is null and horsegpt.social_door_person(p.author);

create view horsegpt.public_pages_v with (security_barrier) as
  select pr.id, pr.slug, pr.name, pr.kind, pr.about, pr.city, pr.state, pr.photo_path, pr.website, pr.disciplines, pr.verified_at
  from horsegpt.profiles pr
  where horsegpt.social_switch_on('social_public_door') and pr.audience = 'public' and pr.hidden_at is null and not pr.is_minor
    and horsegpt.public_owner_ok(pr.owner_id);

create view horsegpt.public_groups_v with (security_barrier) as
  select g.id, g.slug, g.name, g.kind, g.about, g.city, g.state, g.created_at
  from horsegpt.groups g
  where horsegpt.social_switch_on('social_public_door') and g.audience = 'public' and g.hidden_at is null
    and horsegpt.public_owner_ok(g.owner_id);

alter view horsegpt.public_people_v owner to postgres;
alter view horsegpt.public_posts_v owner to postgres;
alter view horsegpt.public_pages_v owner to postgres;
alter view horsegpt.public_groups_v owner to postgres;
revoke all on horsegpt.public_people_v, horsegpt.public_posts_v, horsegpt.public_pages_v, horsegpt.public_groups_v from public;
grant select on horsegpt.public_people_v, horsegpt.public_posts_v, horsegpt.public_pages_v, horsegpt.public_groups_v to anon, authenticated, service_role;
