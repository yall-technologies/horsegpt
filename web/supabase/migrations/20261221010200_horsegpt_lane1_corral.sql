-- Lane 1 Corral: posts, groups, live rooms. Additive.
-- Undo: supabase/undo/UNDO_20261221010200_horsegpt_lane1_corral.sql

create table if not exists horsegpt.corral_groups (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  visibility text not null default 'members' check (visibility in ('public', 'members')),
  created_at timestamptz not null default now()
);
create index if not exists idx_corral_groups_owner on horsegpt.corral_groups (owner_id);
alter table horsegpt.corral_groups enable row level security;
alter table horsegpt.corral_groups force row level security;
drop policy if exists corral_groups_read on horsegpt.corral_groups;
create policy corral_groups_read on horsegpt.corral_groups
  for select to anon, authenticated
  using (visibility = 'public' or (select auth.uid()) is not null or horsegpt.is_admin());
revoke all on horsegpt.corral_groups from public, anon, authenticated;
grant select on horsegpt.corral_groups to anon, authenticated;

create table if not exists horsegpt.corral_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null,
  group_id uuid,
  body text not null check (char_length(body) between 1 and 4000),
  media_kind text not null default 'none' check (media_kind in ('none', 'photo', 'video')),
  media_path text,
  age_gate text not null default '13+' check (age_gate in ('4+', '9+', '13+', '16+', '18+')),
  visibility text not null default 'members' check (visibility in ('public', 'members', 'circle')),
  created_at timestamptz not null default now()
);
alter table horsegpt.corral_posts add column if not exists visibility text not null default 'members';
create index if not exists idx_corral_posts_author on horsegpt.corral_posts (author_id, created_at desc);
create index if not exists idx_corral_posts_group on horsegpt.corral_posts (group_id, created_at desc);
alter table horsegpt.corral_posts enable row level security;
alter table horsegpt.corral_posts force row level security;
drop policy if exists corral_posts_read on horsegpt.corral_posts;
create policy corral_posts_read on horsegpt.corral_posts
  for select to anon, authenticated
  using (
    horsegpt.is_admin()
    or author_id = (select auth.uid())
    or visibility = 'public'
    or (visibility = 'members' and (select auth.uid()) is not null)
  );
revoke all on horsegpt.corral_posts from public, anon, authenticated;
grant select on horsegpt.corral_posts to anon, authenticated;

create table if not exists horsegpt.corral_live_rooms (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  age_gate text not null default '18+' check (age_gate = '18+'),
  status text not null default 'scheduled' check (status in ('scheduled', 'live', 'ended')),
  created_at timestamptz not null default now()
);
create index if not exists idx_corral_live_rooms_host on horsegpt.corral_live_rooms (host_id, status);
alter table horsegpt.corral_live_rooms enable row level security;
alter table horsegpt.corral_live_rooms force row level security;
drop policy if exists corral_live_rooms_read on horsegpt.corral_live_rooms;
create policy corral_live_rooms_read on horsegpt.corral_live_rooms
  for select to authenticated
  using ((select auth.uid()) is not null or horsegpt.is_admin());
revoke all on horsegpt.corral_live_rooms from public, anon, authenticated;
grant select on horsegpt.corral_live_rooms to authenticated;

create or replace function horsegpt.corral_create_post(p_body text, p_media_kind text, p_media_path text, p_group uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  insert into horsegpt.corral_posts (author_id, group_id, body, media_kind, media_path)
  values (v_uid, p_group, btrim(p_body), coalesce(p_media_kind, 'none'), p_media_path)
  returning id into v_id;
  insert into ident.things (entity_type, kind, home_table, home_key, claim_status, owner_user_id)
  values ('post_media_content', 'post', 'horsegpt.corral_posts', v_id::text, 'claimed', v_uid)
  on conflict (home_table, home_key) do nothing;
  return v_id;
end $$;

create or replace function horsegpt.corral_feed(p_limit integer)
returns setof horsegpt.corral_posts
language sql stable security definer set search_path = '' as $$
  select p.* from horsegpt.corral_posts p
   where p.visibility = 'public'
      or p.author_id = (select auth.uid())
      or (p.visibility = 'members' and (select auth.uid()) is not null)
   order by p.created_at desc
   limit least(coalesce(p_limit, horsegpt.setting_int('feed_page_size', 20)), horsegpt.setting_int('feed_page_size', 20));
$$;

revoke all on function horsegpt.corral_create_post(text, text, text, uuid) from public, anon;
revoke all on function horsegpt.corral_feed(integer) from public;
grant execute on function horsegpt.corral_create_post(text, text, text, uuid) to authenticated;
grant execute on function horsegpt.corral_feed(integer) to anon, authenticated;
