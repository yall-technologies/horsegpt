-- Corral W33 (Phase 3 Track A), S18: feed controls.
--   topic_prefs (show more or less of a #topic, for 1, 3 or 7 days or until changed), snoozes (hide a member
--   from my feeds for the Admin's snooze days), restricts (their comments on my posts show only to them and me),
--   not_interested (hide one post), pinned_feeds (my own order of feed tabs) and my watch history (read and
--   clear). The feed hooks from 20261219111600 take the new rules; For you adds social_rank_extra, a small
--   ranking hook with its own Admin weight (social_rank_topic). Topic choices have an Admin switch.
-- Additive only. Undo: supabase/undo/UNDO_20261219111700_*.sql.

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, label, category, unit) values
  ('social_snooze_days', '30'::jsonb, false, false, 'Days a snooze hides someone from my feeds.', 'integer', 1, 365, 'Feed: snooze length', 'Social', 'days'),
  ('social_topic_pref_days', '[1, 3, 7]'::jsonb, false, false, 'Day choices offered for show more or less of a topic.', 'json', null, null, 'Feed: topic choice lengths', 'Social', null),
  ('social_rank_topic', '30'::jsonb, false, false, 'For you: weight for topics a member asked to see more of.', 'integer', 0, 100, 'For you: more of a topic', 'Social', 'points')
on conflict (key) do nothing;
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('social_topic_feeds', true, false, 'Show more or less of a topic. Off: choices hidden and not applied.')
on conflict (key) do nothing;

create table horsegpt.topic_prefs (
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  topic text not null check (topic ~ '^[a-z0-9_]{1,60}$'),
  pref text not null check (pref in ('more', 'less')),
  expires_at timestamptz,
  set_at timestamptz not null default now(),
  primary key (owner, topic)
);
create table horsegpt.snoozes (
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  target uuid not null references auth.users (id) on delete cascade,
  until timestamptz not null default now(),
  primary key (owner, target),
  check (owner <> target)
);
create table horsegpt.restricts (
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  target uuid not null references auth.users (id) on delete cascade,
  set_at timestamptz not null default now(),
  primary key (owner, target),
  check (owner <> target)
);
create table horsegpt.not_interested (
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  post_id uuid not null references horsegpt.posts (id) on delete cascade,
  set_at timestamptz not null default now(),
  primary key (owner, post_id)
);
create table horsegpt.pinned_feeds (
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  feed_key text not null check (feed_key ~ '^[a-z_]{2,20}(:[0-9a-f-]{36})?$'),
  position integer not null check (position between 1 and 50),
  primary key (owner, feed_key)
);
alter table horsegpt.topic_prefs enable row level security;
alter table horsegpt.snoozes enable row level security;
alter table horsegpt.restricts enable row level security;
alter table horsegpt.not_interested enable row level security;
alter table horsegpt.pinned_feeds enable row level security;
grant select, insert, update, delete on horsegpt.topic_prefs, horsegpt.snoozes, horsegpt.restricts, horsegpt.not_interested, horsegpt.pinned_feeds to authenticated;
create policy topic_prefs_owner on horsegpt.topic_prefs for all to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy snoozes_owner on horsegpt.snoozes for all to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy restricts_owner on horsegpt.restricts for all to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy not_interested_owner on horsegpt.not_interested for all to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy pinned_feeds_owner on horsegpt.pinned_feeds for all to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));

-- A snooze lasts the Admin's snooze days from when it is set.
create function horsegpt.snooze_until() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  new.until := now() + make_interval(days => greatest(1, coalesce(horsegpt.social_setting_int('social_snooze_days'), 30)));
  return new;
end;
$$;
alter function horsegpt.snooze_until() owner to postgres;
create trigger snooze_until before insert or update on horsegpt.snoozes for each row execute function horsegpt.snooze_until();

-- A restricted person's new comments on my posts are held like hidden words: only they and I see them.
create function horsegpt.restrict_comment_rule() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from horsegpt.restricts r where r.owner = horsegpt.post_author(new.post_id) and r.target = new.author) then
    new.filtered_at := coalesce(new.filtered_at, now());
  end if;
  return new;
end;
$$;
alter function horsegpt.restrict_comment_rule() owner to postgres;
create trigger restrict_comment_rule before insert on horsegpt.post_comments for each row execute function horsegpt.restrict_comment_rule();

create function horsegpt.topic_on(p_post uuid, p_pref text) returns boolean
  language sql stable security definer set search_path = '' as $$
  select coalesce((select f.enabled from horsegpt.feature_flags f where f.key = 'social_topic_feeds'), true)
     and exists (select 1 from horsegpt.topic_prefs t join horsegpt.posts p on p.id = p_post
                 where t.owner = (select auth.uid()) and t.pref = p_pref and (t.expires_at is null or t.expires_at > now())
                   and strpos(lower(coalesce(p.body, '')), '#' || t.topic) > 0);
$$;
alter function horsegpt.topic_on(uuid, text) owner to postgres;

CREATE OR REPLACE FUNCTION horsegpt.social_feed_ok(p_post uuid, p_author uuid, p_scope text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select horsegpt.post_share_ok(p_post)
     and (p_scope in ('post', 'author', 'animal') or p_author = (select auth.uid())
          or (not exists (select 1 from horsegpt.snoozes s where s.owner = (select auth.uid()) and s.target = p_author and s.until > now())
              and not exists (select 1 from horsegpt.not_interested n where n.owner = (select auth.uid()) and n.post_id = p_post)
              and not horsegpt.topic_on(p_post, 'less')));
$function$;

create function horsegpt.social_rank_extra(p_post uuid, p_author uuid) returns numeric
  language sql stable security definer set search_path = '' as $$
  select coalesce(horsegpt.social_setting_int('social_rank_topic'), 0) * horsegpt.topic_on(p_post, 'more')::int::numeric;
$$;
alter function horsegpt.social_rank_extra(uuid, uuid) owner to postgres;
grant execute on function horsegpt.social_rank_extra(uuid, uuid) to authenticated;

-- My watch history: videos I watched, newest first, and a way to clear it.
create function horsegpt.my_watch_history(p_limit integer default 50)
  returns table (video_id uuid, last_at timestamptz, seconds integer, finished boolean)
  language sql stable security definer set search_path = '' as $$
  select w.video_id, max(w.at), sum(w.watched_seconds)::int, bool_or(w.finished)
  from horsegpt.watch_events w where w.viewer = (select auth.uid())
  group by w.video_id order by max(w.at) desc
  limit greatest(1, least(coalesce(p_limit, 50), 200));
$$;
alter function horsegpt.my_watch_history(integer) owner to postgres;
grant execute on function horsegpt.my_watch_history(integer) to authenticated;
create function horsegpt.clear_watch_history() returns integer
  language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  delete from horsegpt.watch_events w where w.viewer = (select auth.uid());
  get diagnostics n = row_count;
  return n;
end;
$$;
alter function horsegpt.clear_watch_history() owner to postgres;
grant execute on function horsegpt.clear_watch_history() to authenticated;

-- The feed: same body as 20261219111600 plus the For you ranking hook.
CREATE OR REPLACE FUNCTION "horsegpt"."social_posts"("p_scope" "text", "p_before" timestamp with time zone DEFAULT NULL::timestamp with time zone, "p_limit" integer DEFAULT 20, "p_post" "uuid" DEFAULT NULL::"uuid", "p_author" "uuid" DEFAULT NULL::"uuid") RETURNS TABLE("id" "uuid", "author" "uuid", "author_name" "text", "author_member_no" bigint, "mine" boolean, "body" "text", "media" "text"[], "audience" "text", "team_profile_id" "uuid", "team_name" "text", "share_kind" "text", "share_ref" "uuid", "share_snapshot" "jsonb", "created_at" timestamp with time zone, "comments" integer, "reactions" "jsonb", "my_reaction" "text", "tags" "jsonb", "reason" "text", "hidden" boolean, "hidden_reason" "text")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  with me as (select (select auth.uid()) as id,
                     (select a.residence_state from horsegpt.accounts a where a.user_id = (select auth.uid())) as state),
       w as (select coalesce(horsegpt.social_setting_int('social_rank_followed'), 0) as followed,
                    coalesce(horsegpt.social_setting_int('social_rank_interaction'), 0) as interaction,
                    coalesce(horsegpt.social_setting_int('social_rank_recency'), 0) as recency,
                    coalesce(horsegpt.social_setting_int('social_rank_media'), 0) as media,
                    coalesce(horsegpt.social_setting_int('social_rank_new_poster'), 0) as new_poster,
                    coalesce(horsegpt.social_setting_int('social_rank_nearby'), 0) as nearby,
                    greatest(1, coalesce(horsegpt.social_setting_int('social_rank_window_hours'), 72)) as window_h,
                    greatest(1, coalesce(horsegpt.social_setting_int('social_rank_new_poster_posts'), 5)) as first_posts,
                    greatest(1, coalesce(horsegpt.social_setting_int('social_rank_interaction_days'), 30)) as look_days)
  select p.id, p.author, coalesce(horsegpt.display_name(p.author), 'Member'), horsegpt.member_no_of(p.author),
         p.author = me.id, p.body, p.media, p.audience, p.team_profile_id,
         (select tp.name from horsegpt.profiles tp where tp.id = p.team_profile_id and horsegpt.social_page_visible(tp.id)),
         p.share_kind, p.share_ref, p.share_snapshot, p.created_at,
         (select count(*)::int from horsegpt.post_comments c where c.post_id = p.id
            and (c.author = me.id or (c.hidden_at is null and horsegpt.account_active(c.author) and not horsegpt.blocked_either(c.author)))),
         coalesce((select jsonb_object_agg(x.kind, x.n) from (
                     select r.kind, count(*)::int n from horsegpt.post_reactions r
                     where r.post_id = p.id and not horsegpt.blocked_by_me(r.user_id) group by r.kind) x), '{}'::jsonb),
         (select r.kind from horsegpt.post_reactions r where r.post_id = p.id and r.user_id = me.id),
         coalesce((select jsonb_agg(t.tag order by t.ord) from (
            select 1 as ord, jsonb_build_object('kind', 'animal', 'id', an.id, 'name',
                     case when an.barn_name is not null and an.barn_name <> an.name then an.name || ' (' || an.barn_name || ')' else an.name end) as tag
              from horsegpt.post_tags pt join horsegpt.animals an on an.id = pt.tag_id
              where pt.post_id = p.id and pt.tag_kind = 'animal' and horsegpt.social_animal_visible(an.id)
            union all
            select 2, jsonb_build_object('kind', 'profile', 'id', pr.id, 'name', pr.name, 'slug', pr.slug)
              from horsegpt.post_tags pt join horsegpt.profiles pr on pr.id = pt.tag_id
              where pt.post_id = p.id and pt.tag_kind = 'profile' and horsegpt.social_page_visible(pr.id)
            union all
            select 3, jsonb_build_object('kind', 'member', 'id', pt.tag_id, 'name', horsegpt.display_name(pt.tag_id),
                                         'member_no', horsegpt.member_no_of(pt.tag_id))
              from horsegpt.post_tags pt
              where pt.post_id = p.id and pt.tag_kind = 'member' and horsegpt.account_active(pt.tag_id)
                and not horsegpt.blocked_either(pt.tag_id)
                and (not horsegpt.is_minor_account(pt.tag_id) or horsegpt.is_connected(me.id, pt.tag_id))
            union all
            select 4, jsonb_build_object('kind', 'event', 'id', ev.id, 'name', ev.name, 'slug', ev.slug)
              from horsegpt.post_tags pt join horsegpt.events ev on ev.id = pt.tag_id
              where pt.post_id = p.id and pt.tag_kind = 'event') t), '[]'::jsonb),
         case when p_scope <> 'following' or p.author = me.id then null
              when horsegpt.follows_member(me.id, p.author) then 'You follow ' || coalesce(horsegpt.display_name(p.author), 'this member')
              when p.audience = 'team' and horsegpt.is_team_member(p.team_profile_id) then 'Your farm team'
              else (select 'You follow ' || pr.name from horsegpt.post_tags pt
                      join horsegpt.follows f on f.follower = me.id and f.target_kind = pt.tag_kind and f.target_id = pt.tag_id
                      join horsegpt.profiles pr on pr.id = pt.tag_id
                    where pt.post_id = p.id and pt.tag_kind = 'profile' limit 1) end,
         p.hidden_at is not null,
         case when p.hidden_at is not null then horsegpt.social_hidden_reason('post', p.id, p.author) end
  from horsegpt.posts p, me, w
  where horsegpt.is_member()
    and p.deleted_at is null and (p.status = 'live' or p.author = me.id)
    and horsegpt.post_visible(p.author, p.audience, p.team_profile_id, p.hidden_at)
    and horsegpt.social_feed_ok(p.id, p.author, p_scope)
    and (p.audience <> 'followers' or p.author = me.id or not horsegpt.circle_hidden_from(p.author))
    and p.created_at < coalesce(p_before, 'infinity'::timestamptz)
    and case p_scope
      when 'post' then p.id = p_post
      -- Posts tagged with a horse (p_post carries the horse id), minus the ones its owner hid from the horse page.
      when 'animal' then p.hidden_at is null
           and exists (select 1 from horsegpt.post_tags t where t.post_id = p.id and t.tag_kind = 'animal' and t.tag_id = p_post)
           and not exists (select 1 from horsegpt.post_tag_hides h where h.post_id = p.id and h.animal_id = p_post)
      when 'author' then p.author = p_author and (p.hidden_at is null or p.author = me.id)
      when 'everyone' then (p.hidden_at is null or p.author = me.id)
      -- For you (SO-10): everything I can see from the ranking window, ordered by the Admin's weights below.
      when 'for_you' then (p.hidden_at is null or p.author = me.id)
           and p.created_at > now() - make_interval(hours => w.window_h)
      -- Nearby: members in my state, newest first.
      when 'nearby' then p.hidden_at is null and p.author <> me.id and me.state is not null
           and exists (select 1 from horsegpt.accounts a where a.user_id = p.author and a.residence_state = me.state)
      when 'following' then (p.hidden_at is null or p.author = me.id)
           and (p.author = me.id
                or exists (select 1 from horsegpt.follows f where f.follower = me.id
                           and f.target_kind = 'member' and f.target_id = p.author)
                or exists (select 1 from horsegpt.post_tags t join horsegpt.follows f
                             on f.follower = me.id and f.target_kind = t.tag_kind and f.target_id = t.tag_id
                           where t.post_id = p.id and t.tag_kind in ('profile', 'animal'))
                or (p.audience = 'team' and horsegpt.is_team_member(p.team_profile_id)))
      else horsegpt.social_scope_ok(p_scope, p.id, p.author, p_post) end
    and (p_scope in ('post', 'author', 'animal')
         or (not exists (select 1 from horsegpt.mutes m where m.muter = me.id and m.target_kind = 'member' and m.target_id = p.author)
             and not exists (select 1 from horsegpt.post_tags t join horsegpt.mutes m
                               on m.muter = me.id and m.target_kind = 'profile' and m.target_id = t.tag_id
                             where t.post_id = p.id and t.tag_kind = 'profile')))
  order by case when p_scope = 'for_you' then
             w.followed * (horsegpt.follows_member(me.id, p.author)
                           or exists (select 1 from horsegpt.post_tags t join horsegpt.follows f
                                        on f.follower = me.id and f.target_kind = t.tag_kind and f.target_id = t.tag_id
                                      where t.post_id = p.id and t.tag_kind in ('profile', 'animal')))::int
           + w.interaction * (exists (select 1 from horsegpt.post_comments c join horsegpt.posts op on op.id = c.post_id
                                       where c.author = me.id and op.author = p.author and c.created_at > now() - make_interval(days => w.look_days))
                              or exists (select 1 from horsegpt.post_reactions r join horsegpt.posts op on op.id = r.post_id
                                       where r.user_id = me.id and op.author = p.author and r.created_at > now() - make_interval(days => w.look_days)))::int
           + w.recency * greatest(0, 1 - extract(epoch from now() - p.created_at) / (w.window_h * 3600.0))
           + w.media * (cardinality(p.media) > 0)::int
           + w.new_poster * ((select count(*) from horsegpt.posts op where op.author = p.author) <= w.first_posts)::int
           + w.nearby * (me.state is not null and exists (select 1 from horsegpt.accounts a where a.user_id = p.author and a.residence_state = me.state))::int
           + horsegpt.social_rank_extra(p.id, p.author)
           end desc nulls last,
           p.created_at desc
  limit greatest(1, least(coalesce(p_limit, 20), 100));
$$;
