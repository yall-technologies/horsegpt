-- Corral W18 (Phase 3 Track A), SO-05 / SO-06 / S9.
--   Day-one follows: when a new member finishes setup, they follow the official HorseGPT page(s) (Admin's list in
--   social_official_pages), people they already share a team or barn with, the people and pages the person who invited
--   them follows, and the inviter's own pages, up to social_day_one_people and social_day_one_businesses. Off when
--   Admin switches social_day_one_follows off. They can unfollow any of them. (Following the inviter already happens
--   at sign-up.) apply_day_one_follows() keeps its name and now reads the counts instead of a fixed 20 and 10.
--   Program circles: a horse enrolled in a program joins its owner to that program's circle (why: the horse), so
--   everyone in the same program is grouped and connections say why. Off with social_auto_join. Joined from the
--   enrollment row today; at join-up My Horses' horse events can feed the same function.
-- Additive only. Undo: supabase/undo/UNDO_20261219110700_*.sql puts back the earlier apply_day_one_follows.

create table horsegpt.social_official_pages (
  profile_id uuid primary key references horsegpt.profiles (id) on delete cascade,
  added_by uuid default auth.uid(),
  added_at timestamptz not null default now()
);
alter table horsegpt.social_official_pages owner to postgres;
alter table horsegpt.social_official_pages enable row level security;
alter table horsegpt.social_official_pages force row level security;
revoke all on horsegpt.social_official_pages from public, anon, authenticated;
grant select on horsegpt.social_official_pages to authenticated;
grant all on horsegpt.social_official_pages to service_role;
create policy social_official_pages_read on horsegpt.social_official_pages for select to authenticated using (true);

-- Admin adds or removes an official page (logged).
create function horsegpt.admin_set_official_page(p_profile uuid, p_on boolean, p_reason text default null) returns void
  language plpgsql volatile security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_on then
    insert into horsegpt.social_official_pages (profile_id) values (p_profile) on conflict do nothing;
  else
    delete from horsegpt.social_official_pages where profile_id = p_profile;
  end if;
  perform horsegpt.audit_write('social.official_page', 'profile', p_profile::text, null, jsonb_build_object('on', p_on), p_reason);
end $$;
alter function horsegpt.admin_set_official_page(uuid, boolean, text) owner to postgres;
revoke all on function horsegpt.admin_set_official_page(uuid, boolean, text) from public, anon;
grant execute on function horsegpt.admin_set_official_page(uuid, boolean, text) to authenticated;

create function horsegpt.social_switch_on(p_key text) returns boolean
  language sql stable security definer set search_path = '' as $$
  select coalesce((select f.enabled from horsegpt.feature_flags f where f.key = p_key), false);
$$;
alter function horsegpt.social_switch_on(text) owner to postgres;

-- The day-one follows for one member. Server-side only (setup trigger and apply_day_one_follows).
create function horsegpt.day_one_follows_for(p_user uuid) returns integer
  language plpgsql volatile security definer set search_path = '' as $$
declare
  v_inviter uuid := (select a.invited_by from horsegpt.accounts a where a.user_id = p_user);
  v_people int := greatest(0, coalesce(horsegpt.social_setting_int('social_day_one_people'), 0));
  v_pages int := greatest(0, coalesce(horsegpt.social_setting_int('social_day_one_businesses'), 0));
  v_n int := 0; v_k int;
begin
  if p_user is null or not horsegpt.social_switch_on('social_day_one_follows') then return 0; end if;
  insert into horsegpt.follows (follower, target_kind, target_id, source)
  select p_user, 'profile', o.profile_id, 'day_one' from horsegpt.social_official_pages o
  on conflict do nothing;
  get diagnostics v_k = row_count; v_n := v_n + v_k;

  insert into horsegpt.follows (follower, target_kind, target_id, source)
  select p_user, 'member', c.user_id, 'day_one' from (
    select x.user_id, min(x.rank_no) as rank_no from (
      select m2.user_id, 1 as rank_no from horsegpt.org_members m1
        join horsegpt.org_members m2 on m2.profile_id = m1.profile_id and m2.status = 'active'
       where m1.user_id = p_user and m1.status = 'active'
      union all
      select b2.user_id, 1 from horsegpt.barn_members b1
        join horsegpt.barn_members b2 on b2.barn_id = b1.barn_id and b2.removed_at is null
       where b1.user_id = p_user and b1.removed_at is null
      union all
      select f.target_id, 2 from horsegpt.follows f
       where f.follower = v_inviter and f.target_kind = 'member' and not f.is_private) x
    where x.user_id <> p_user and horsegpt.account_active(x.user_id)
      and not horsegpt.is_minor_account(x.user_id)
      and not exists (select 1 from horsegpt.blocks bl where (bl.blocker = p_user and bl.blocked = x.user_id) or (bl.blocker = x.user_id and bl.blocked = p_user))
    group by x.user_id order by min(x.rank_no) limit v_people) c
  on conflict do nothing;
  get diagnostics v_k = row_count; v_n := v_n + v_k;

  insert into horsegpt.follows (follower, target_kind, target_id, source)
  select p_user, 'profile', c.id, 'day_one' from (
    select x.id, min(x.rank_no) as rank_no from (
      select m.profile_id as id, 1 as rank_no from horsegpt.org_members m where m.user_id = p_user and m.status = 'active'
      union all
      select p.id, 2 from horsegpt.profiles p where p.owner_id = v_inviter
      union all
      select f.target_id, 3 from horsegpt.follows f where f.follower = v_inviter and f.target_kind = 'profile' and not f.is_private) x
    join horsegpt.profiles p on p.id = x.id
    where p.kind::text in ('business', 'farm', 'producer', 'organization') and p.hidden_at is null and not p.is_minor
      and p.audience in ('public', 'members')
    group by x.id order by min(x.rank_no) limit v_pages) c
  on conflict do nothing;
  get diagnostics v_k = row_count; v_n := v_n + v_k;
  return v_n;
end $$;
alter function horsegpt.day_one_follows_for(uuid) owner to postgres;
revoke all on function horsegpt.day_one_follows_for(uuid) from public, anon, authenticated;

create or replace function horsegpt.apply_day_one_follows() returns integer
  language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  return horsegpt.day_one_follows_for((select auth.uid()));
end $$;

create function horsegpt.social_day_one_on_setup() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if new.setup_done_at is not null and (tg_op = 'INSERT' or old.setup_done_at is null) then
    perform horsegpt.day_one_follows_for(new.user_id);
  end if;
  return null;
end $$;
alter function horsegpt.social_day_one_on_setup() owner to postgres;
create trigger accounts_social_day_one after insert or update of setup_done_at on horsegpt.accounts
  for each row execute function horsegpt.social_day_one_on_setup();

-- SO-05 program circles.
create table horsegpt.program_circles (
  circle_kind text not null check (circle_kind in ('program', 'station', 'clinic', 'business')),
  circle_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  animal_id uuid references horsegpt.animals (id) on delete set null,
  why text check (char_length(why) <= 200),
  joined_at timestamptz not null default now(),
  primary key (circle_kind, circle_id, user_id)
);
alter table horsegpt.program_circles owner to postgres;
alter table horsegpt.program_circles enable row level security;
alter table horsegpt.program_circles force row level security;
revoke all on horsegpt.program_circles from public, anon, authenticated;
grant select, delete on horsegpt.program_circles to authenticated;
grant all on horsegpt.program_circles to service_role;
create policy program_circles_own on horsegpt.program_circles for select to authenticated using (user_id = (select auth.uid()));
create policy program_circles_leave on horsegpt.program_circles for delete to authenticated using (user_id = (select auth.uid()));

create function horsegpt.circle_join_for_enrollment() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare v_owner uuid; v_name text;
begin
  if new.program_id is null or not horsegpt.social_switch_on('social_auto_join') then return null; end if;
  select a.owner_id, a.name into v_owner, v_name from horsegpt.animals a where a.id = new.animal_id;
  if v_owner is null then return null; end if;
  insert into horsegpt.program_circles (circle_kind, circle_id, user_id, animal_id, why)
  values ('program', new.program_id, v_owner, new.animal_id, left('Your horse ' || coalesce(v_name, '') || ' is enrolled', 200))
  on conflict do nothing;
  return null;
end $$;
alter function horsegpt.circle_join_for_enrollment() owner to postgres;
create trigger program_enrollments_circle after insert on horsegpt.program_enrollments
  for each row execute function horsegpt.circle_join_for_enrollment();

-- My circles, and the other members in one of them (blocked people left out), with why.
create function horsegpt.my_circles()
  returns table (circle_kind text, circle_id uuid, name text, why text, members integer)
  language sql stable security definer set search_path = '' as $$
  select c.circle_kind, c.circle_id,
         case c.circle_kind when 'program' then (select p.name from horsegpt.programs p where p.id = c.circle_id) end,
         c.why,
         (select count(*)::int from horsegpt.program_circles o where o.circle_kind = c.circle_kind and o.circle_id = c.circle_id)
  from horsegpt.program_circles c
  where c.user_id = (select auth.uid()) and horsegpt.is_member()
  order by c.joined_at desc;
$$;
alter function horsegpt.my_circles() owner to postgres;
revoke all on function horsegpt.my_circles() from public, anon;
grant execute on function horsegpt.my_circles() to authenticated;

create function horsegpt.circle_people(p_kind text, p_circle uuid, p_limit integer default 50)
  returns table (user_id uuid, name text, why text)
  language sql stable security definer set search_path = '' as $$
  select o.user_id, horsegpt.display_name(o.user_id), o.why
  from horsegpt.program_circles o
  where o.circle_kind = p_kind and o.circle_id = p_circle and o.user_id <> (select auth.uid())
    and exists (select 1 from horsegpt.program_circles me where me.circle_kind = p_kind and me.circle_id = p_circle and me.user_id = (select auth.uid()))
    and horsegpt.account_active(o.user_id) and not horsegpt.blocked_either(o.user_id)
  order by o.joined_at
  limit greatest(1, least(coalesce(p_limit, 50), coalesce(horsegpt.social_setting_int('social_follower_list_max'), 500)));
$$;
alter function horsegpt.circle_people(text, uuid, integer) owner to postgres;
revoke all on function horsegpt.circle_people(text, uuid, integer) from public, anon;
grant execute on function horsegpt.circle_people(text, uuid, integer) to authenticated;
