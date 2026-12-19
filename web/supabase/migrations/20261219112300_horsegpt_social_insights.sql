-- Corral W39 (Phase 3 Track A), S23: insights.
--   post_views and page_views (one row per viewer per day, written when a post or page is opened),
--   post_daily_stats, page_daily_stats and live_stats (daily roll-ups from the source rows), social_rollup_insights
--   (rebuilds one day; safe to run again; the server timer /api/cron/social-insights calls it each night, so no
--   database job extension is needed) and my insight reads: a post's author, a page's managers and admins only.
--   Insights have an Admin switch (social_insights).
-- Additive only. Undo: supabase/undo/UNDO_20261219112300_*.sql.

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, label, category, unit) values
  ('social_insights_days', '28'::jsonb, false, false, 'Days shown on insight screens.', 'integer', 7, 365, 'Insights: window', 'Social', 'days')
on conflict (key) do nothing;
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('social_insights', true, false, 'Insights for posts, pages and live. Off: insight screens hidden; counting goes on.')
on conflict (key) do nothing;

create table horsegpt.post_views (
  post_id uuid not null references horsegpt.posts (id) on delete cascade,
  viewer uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day date not null default current_date,
  primary key (post_id, viewer, day)
);
create table horsegpt.page_views (
  profile_id uuid not null references horsegpt.profiles (id) on delete cascade,
  viewer uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day date not null default current_date,
  primary key (profile_id, viewer, day)
);
create table horsegpt.post_daily_stats (
  post_id uuid not null references horsegpt.posts (id) on delete cascade,
  day date not null,
  views integer not null default 0, reactions integer not null default 0, comments integer not null default 0, reposts integer not null default 0,
  primary key (post_id, day)
);
create table horsegpt.page_daily_stats (
  profile_id uuid not null references horsegpt.profiles (id) on delete cascade,
  day date not null,
  views integer not null default 0, new_followers integer not null default 0, followers integer not null default 0, posts integer not null default 0,
  primary key (profile_id, day)
);
create table horsegpt.live_stats (
  stream_id uuid not null references horsegpt.streams (id) on delete cascade,
  day date not null,
  minutes integer not null default 0,
  primary key (stream_id, day)
);
alter table horsegpt.post_views enable row level security;
alter table horsegpt.page_views enable row level security;
alter table horsegpt.post_daily_stats enable row level security;
alter table horsegpt.page_daily_stats enable row level security;
alter table horsegpt.live_stats enable row level security;
grant insert on horsegpt.post_views, horsegpt.page_views to authenticated;
grant select on horsegpt.post_daily_stats, horsegpt.page_daily_stats, horsegpt.live_stats to authenticated;
create policy post_views_insert on horsegpt.post_views for insert to authenticated
  with check (viewer = (select auth.uid()) and day = current_date and horsegpt.can_see_post(post_id));
create policy page_views_insert on horsegpt.page_views for insert to authenticated
  with check (viewer = (select auth.uid()) and day = current_date and horsegpt.social_page_visible(profile_id));
create policy post_stats_read on horsegpt.post_daily_stats for select to authenticated
  using (horsegpt.social_post_author(post_id) = (select auth.uid()) or horsegpt.is_admin());
create policy page_stats_read on horsegpt.page_daily_stats for select to authenticated
  using (horsegpt.page_manager(profile_id) or horsegpt.is_admin());
create function horsegpt.stream_owner(p_stream uuid) returns uuid
  language sql stable security definer set search_path = '' as $$ select s.owner_id from horsegpt.streams s where s.id = p_stream; $$;
alter function horsegpt.stream_owner(uuid) owner to postgres;
create policy live_stats_read on horsegpt.live_stats for select to authenticated
  using (horsegpt.stream_owner(stream_id) = (select auth.uid()) or horsegpt.is_admin());

-- Rebuild one day of insights from the source rows. Run by the nightly timer with the service key; admins may run it too.
create function horsegpt.social_rollup_insights(p_day date) returns integer
  language plpgsql security definer set search_path = '' as $$
declare n integer := 0; c integer;
begin
  if (select auth.uid()) is not null and not horsegpt.is_admin() then
    raise exception 'HG_NOT_YOURS: admins only' using errcode = '42501';
  end if;
  insert into horsegpt.post_daily_stats (post_id, day, views, reactions, comments, reposts)
  select x.post_id, p_day, sum(x.v)::int, sum(x.r)::int, sum(x.c)::int, sum(x.q)::int from (
    select v.post_id, 1 as v, 0 as r, 0 as c, 0 as q from horsegpt.post_views v where v.day = p_day
    union all select r.post_id, 0, 1, 0, 0 from horsegpt.post_reactions r where r.created_at::date = p_day
    union all select m.post_id, 0, 0, 1, 0 from horsegpt.post_comments m where m.created_at::date = p_day
    union all select q.quote_of, 0, 0, 0, 1 from horsegpt.posts q where q.quote_of is not null and q.created_at::date = p_day
  ) x group by x.post_id
  on conflict (post_id, day) do update set views = excluded.views, reactions = excluded.reactions, comments = excluded.comments, reposts = excluded.reposts;
  get diagnostics c = row_count; n := n + c;
  insert into horsegpt.page_daily_stats (profile_id, day, views, new_followers, followers, posts)
  select pr.id, p_day,
         (select count(*) from horsegpt.page_views v where v.profile_id = pr.id and v.day = p_day)::int,
         (select count(*) from horsegpt.follows f where f.target_kind = 'profile' and f.target_id = pr.id and f.created_at::date = p_day)::int,
         (select count(*) from horsegpt.follows f where f.target_kind = 'profile' and f.target_id = pr.id and f.created_at::date <= p_day)::int,
         (select count(*) from horsegpt.posts p where p.actor_page_id = pr.id and p.created_at::date = p_day)::int
  from horsegpt.profiles pr
  where exists (select 1 from horsegpt.page_views v where v.profile_id = pr.id and v.day = p_day)
     or exists (select 1 from horsegpt.follows f where f.target_kind = 'profile' and f.target_id = pr.id and f.created_at::date = p_day)
     or exists (select 1 from horsegpt.posts p where p.actor_page_id = pr.id and p.created_at::date = p_day)
  on conflict (profile_id, day) do update set views = excluded.views, new_followers = excluded.new_followers, followers = excluded.followers, posts = excluded.posts;
  get diagnostics c = row_count; n := n + c;
  insert into horsegpt.live_stats (stream_id, day, minutes)
  select s.id, p_day, greatest(0, extract(epoch from least(coalesce(s.ended_at, now()), (p_day + 1)::timestamptz) - greatest(s.starts_at, p_day::timestamptz)) / 60)::int
  from horsegpt.streams s
  where s.starts_at is not null and s.starts_at < (p_day + 1)::timestamptz and coalesce(s.ended_at, now()) > p_day::timestamptz
  on conflict (stream_id, day) do update set minutes = excluded.minutes;
  get diagnostics c = row_count; n := n + c;
  return n;
end;
$$;
alter function horsegpt.social_rollup_insights(date) owner to postgres;
grant execute on function horsegpt.social_rollup_insights(date) to authenticated, service_role;

-- My posts' totals over the last p_days (from the roll-ups), newest post first.
create function horsegpt.my_post_insights(p_days integer default 28)
  returns table (post_id uuid, body text, created_at timestamptz, views integer, reactions integer, comments integer, reposts integer)
  language sql stable security invoker set search_path = '' as $$
  select p.id, left(coalesce(p.body, ''), 120), p.created_at,
         coalesce(sum(s.views), 0)::int, coalesce(sum(s.reactions), 0)::int, coalesce(sum(s.comments), 0)::int, coalesce(sum(s.reposts), 0)::int
  from horsegpt.posts p
  left join horsegpt.post_daily_stats s on s.post_id = p.id and s.day > current_date - greatest(1, coalesce(p_days, 28))
  where p.author = (select auth.uid()) and p.deleted_at is null and horsegpt.social_flag('social_insights')
  group by p.id order by p.created_at desc limit 100;
$$;
grant execute on function horsegpt.my_post_insights(integer) to authenticated;
