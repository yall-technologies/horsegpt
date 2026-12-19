-- Corral W34 (Phase 3 Track A), S19: hashtags and discipline hubs.
--   hashtags (one row per #tag, lower case), post_hashtags (filled from the post text by a trigger, up to the
--   Admin's per-post setting, 0 = no limit), tag_follows, hubs (the Admin's list of disciplines, each fed by
--   its tags) and hub_follows. Feed scopes: one hashtag, tags I follow, one hub. Admin switches: social_hashtags,
--   social_hubs. Hubs are rows, edited in Admin Studio; the starting list is generic disciplines.
-- Additive only. Undo: supabase/undo/UNDO_20261219111800_*.sql.

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, label, category, unit) values
  ('social_hashtags_per_post', '0'::jsonb, false, false, 'Most hashtags one post can carry. 0 means no limit.', 'integer', 0, 100, 'Posts: hashtags per post', 'Social', 'tags'),
  ('social_trend_days', '7'::jsonb, false, false, 'Days of posts counted for trending tags.', 'integer', 1, 90, 'Tags: trending window', 'Social', 'days'),
  ('social_trend_count', '20'::jsonb, false, false, 'How many trending tags to show.', 'integer', 1, 100, 'Tags: trending list length', 'Social', 'tags')
on conflict (key) do nothing;
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('social_hashtags', true, false, 'Hashtag links and tag pages. Off: tags show as plain text.'),
  ('social_hubs', true, false, 'Discipline hubs. Off: hub pages hidden.')
on conflict (key) do nothing;

create table horsegpt.hashtags (
  id uuid primary key default gen_random_uuid(),
  tag text not null unique check (tag ~ '^[a-z0-9_]{1,60}$'),
  created_at timestamptz not null default now()
);
create table horsegpt.post_hashtags (
  post_id uuid not null references horsegpt.posts (id) on delete cascade,
  hashtag_id uuid not null references horsegpt.hashtags (id) on delete cascade,
  primary key (post_id, hashtag_id)
);
create index post_hashtags_tag on horsegpt.post_hashtags (hashtag_id);
create table horsegpt.tag_follows (
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  hashtag_id uuid not null references horsegpt.hashtags (id) on delete cascade,
  followed_at timestamptz not null default now(),
  primary key (owner, hashtag_id)
);
create table horsegpt.hubs (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  name text not null check (char_length(btrim(name)) between 2 and 80),
  about text check (char_length(about) <= 500),
  tags text[] not null default '{}',
  sort integer not null default 100,
  active boolean not null default true
);
create table horsegpt.hub_follows (
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  hub_id uuid not null references horsegpt.hubs (id) on delete cascade,
  followed_at timestamptz not null default now(),
  primary key (owner, hub_id)
);
alter table horsegpt.hashtags enable row level security;
alter table horsegpt.post_hashtags enable row level security;
alter table horsegpt.tag_follows enable row level security;
alter table horsegpt.hubs enable row level security;
alter table horsegpt.hub_follows enable row level security;
grant select on horsegpt.hashtags, horsegpt.post_hashtags, horsegpt.hubs to authenticated;
grant select, insert, delete on horsegpt.tag_follows, horsegpt.hub_follows to authenticated;
grant insert, update on horsegpt.hubs to authenticated;
create policy hashtags_read on horsegpt.hashtags for select to authenticated using (horsegpt.is_member());
create policy post_hashtags_read on horsegpt.post_hashtags for select to authenticated using (horsegpt.can_see_post(post_id));
create policy tag_follows_owner on horsegpt.tag_follows for all to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy hub_follows_owner on horsegpt.hub_follows for all to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy hubs_read on horsegpt.hubs for select to authenticated using (horsegpt.is_member() and (active or horsegpt.is_admin()));
create policy hubs_admin_insert on horsegpt.hubs for insert to authenticated with check (horsegpt.is_admin());
create policy hubs_admin_update on horsegpt.hubs for update to authenticated using (horsegpt.is_admin()) with check (horsegpt.is_admin());

insert into horsegpt.hubs (slug, name, tags, sort) values
  ('barrel-racing', 'Barrel racing', '{barrelracing,barrels}', 1),
  ('pole-bending', 'Pole bending', '{polebending,poles}', 2),
  ('team-roping', 'Team roping', '{teamroping}', 3),
  ('tie-down-roping', 'Tie-down roping', '{tiedown,tiedownroping}', 4),
  ('breakaway-roping', 'Breakaway roping', '{breakaway}', 5),
  ('goat-tying', 'Goat tying', '{goattying}', 6),
  ('steer-wrestling', 'Steer wrestling', '{steerwrestling,bulldogging}', 7),
  ('bronc-riding', 'Bronc riding', '{saddlebronc,bareback,broncriding}', 8),
  ('bull-riding', 'Bull riding', '{bullriding}', 9),
  ('reining', 'Reining', '{reining}', 10),
  ('cutting', 'Cutting', '{cutting}', 11),
  ('cow-horse', 'Cow horse', '{cowhorse,reinedcowhorse}', 12),
  ('ranch-riding', 'Ranch riding', '{ranchriding,ranchhorse}', 13),
  ('western-pleasure', 'Western pleasure', '{westernpleasure}', 14),
  ('trail', 'Trail', '{trail,trailclass}', 15),
  ('halter', 'Halter', '{halter}', 16),
  ('dressage', 'Dressage', '{dressage}', 17),
  ('show-jumping', 'Show jumping', '{showjumping,jumpers}', 18),
  ('hunters', 'Hunters', '{hunters,hunterjumper}', 19),
  ('eventing', 'Eventing', '{eventing}', 20),
  ('endurance', 'Endurance', '{endurance}', 21),
  ('racing', 'Racing', '{racing,horseracing}', 22),
  ('driving', 'Driving', '{driving,carriagedriving}', 23),
  ('breeding', 'Breeding and foals', '{breeding,foals,foal}', 24)
on conflict (slug) do nothing;

create function horsegpt.hashtags_on() returns boolean
  language sql stable security definer set search_path = '' as $$
  select coalesce((select f.enabled from horsegpt.feature_flags f where f.key = 'social_hashtags'), true);
$$;
alter function horsegpt.hashtags_on() owner to postgres;
grant execute on function horsegpt.hashtags_on() to authenticated;

-- Read #tags out of the post text into post_hashtags (new posts and edits).
create function horsegpt.posts_hashtags() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare
  v_tags text[];
  v_max integer := coalesce(horsegpt.social_setting_int('social_hashtags_per_post'), 0);
begin
  select coalesce(array_agg(distinct lower(m[1])), '{}') into v_tags
    from regexp_matches(coalesce(new.body, ''), '(?:^|[^A-Za-z0-9_&])#([A-Za-z0-9_]{1,60})', 'g') as m;
  if v_max > 0 and cardinality(v_tags) > v_max then
    raise exception 'HG_TOO_MANY: up to % hashtags in one post', v_max using errcode = '22023';
  end if;
  if tg_op = 'UPDATE' then
    delete from horsegpt.post_hashtags h where h.post_id = new.id;
  end if;
  if cardinality(v_tags) > 0 then
    insert into horsegpt.hashtags (tag) select unnest(v_tags) on conflict (tag) do nothing;
    insert into horsegpt.post_hashtags (post_id, hashtag_id)
      select new.id, t.id from horsegpt.hashtags t where t.tag = any (v_tags) on conflict do nothing;
  end if;
  return new;
end;
$$;
alter function horsegpt.posts_hashtags() owner to postgres;
create trigger posts_hashtags after insert or update of body on horsegpt.posts
  for each row execute function horsegpt.posts_hashtags();

-- Posts already up get their tags too.
insert into horsegpt.hashtags (tag)
  select distinct lower(m[1]) from horsegpt.posts p,
    regexp_matches(coalesce(p.body, ''), '(?:^|[^A-Za-z0-9_&])#([A-Za-z0-9_]{1,60})', 'g') as m
on conflict (tag) do nothing;
insert into horsegpt.post_hashtags (post_id, hashtag_id)
  select distinct p.id, t.id from horsegpt.posts p
    cross join lateral regexp_matches(coalesce(p.body, ''), '(?:^|[^A-Za-z0-9_&])#([A-Za-z0-9_]{1,60})', 'g') as m
    join horsegpt.hashtags t on t.tag = lower(m[1])
on conflict do nothing;

-- Tag and hub pages: how many posts the caller can see, and the trending list (most posts in the last week).
create function horsegpt.tag_trending(p_days integer default 7, p_limit integer default 20)
  returns table (id uuid, tag text, posts integer)
  language sql stable security definer set search_path = '' as $$
  select t.id, t.tag, count(*)::int
  from horsegpt.hashtags t join horsegpt.post_hashtags h on h.hashtag_id = t.id join horsegpt.posts p on p.id = h.post_id
  where horsegpt.is_member() and horsegpt.hashtags_on() and p.created_at > now() - make_interval(days => greatest(1, coalesce(p_days, 7)))
    and p.deleted_at is null and p.status = 'live' and horsegpt.can_see_post(p.id)
  group by t.id, t.tag order by count(*) desc, t.tag
  limit greatest(1, least(coalesce(p_limit, 20), 100));
$$;
alter function horsegpt.tag_trending(integer, integer) owner to postgres;
grant execute on function horsegpt.tag_trending(integer, integer) to authenticated;

-- Feed scopes: one hashtag, tags I follow, one hub (same rules as 20261219111600 plus these three).
CREATE OR REPLACE FUNCTION horsegpt.social_scope_ok(p_scope text, p_post uuid, p_author uuid, p_ref uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case p_scope
    when 'friends' then horsegpt.are_friends(p_author, (select auth.uid()))
    when 'favorites' then exists (select 1 from horsegpt.member_lists l join horsegpt.list_members m on m.list_id = l.id
                                  where l.owner = (select auth.uid()) and l.kind = 'favorites' and m.member = p_author)
    when 'list' then exists (select 1 from horsegpt.member_lists l join horsegpt.list_members m on m.list_id = l.id
                             where l.id = p_ref and l.owner = (select auth.uid()) and m.member = p_author)
    when 'hashtag' then horsegpt.hashtags_on() and exists (select 1 from horsegpt.post_hashtags h where h.post_id = p_post and h.hashtag_id = p_ref)
    when 'tags' then horsegpt.hashtags_on() and (exists (select 1 from horsegpt.post_hashtags h join horsegpt.tag_follows f on f.hashtag_id = h.hashtag_id
                             where h.post_id = p_post and f.owner = (select auth.uid()))
                     or (coalesce((select f.enabled from horsegpt.feature_flags f where f.key = 'social_hubs'), true)
                         and exists (select 1 from horsegpt.hub_follows hf join horsegpt.hubs u on u.id = hf.hub_id and u.active
                                     join horsegpt.hashtags t on t.tag = any (u.tags) join horsegpt.post_hashtags h on h.hashtag_id = t.id
                                     where hf.owner = (select auth.uid()) and h.post_id = p_post)))
    when 'hub' then coalesce((select f.enabled from horsegpt.feature_flags f where f.key = 'social_hubs'), true)
                    and exists (select 1 from horsegpt.hubs u join horsegpt.hashtags t on t.tag = any (u.tags)
                                join horsegpt.post_hashtags h on h.hashtag_id = t.id
                                where u.id = p_ref and u.active and h.post_id = p_post)
    else false end;
$function$;
