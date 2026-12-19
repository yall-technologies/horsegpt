-- Corral W30 (Phase 3 Track A), S15: rich posts.
--   Carousels (post_slides, a caption and alt text per slide; up to the Admin's carousel setting), polls and votes,
--   collabs (a co-author accepts and is shown on the post), quote reposts (posts.quote_of), pins on my page (up to
--   the Admin's pin setting), drafts and archive (posts.status), delete with restore (posts.deleted_at, restore
--   window from setting), edit history (post_edits), alt text and a Marketplace listing link (listing_ref, kept as
--   an id; Marketplace owns listings). Polls, collabs and reposts each have an Admin switch.
--   status and deleted_at were added in 20261219111000 so the public door honors them; the feed honors them here.
-- Additive only. Undo: supabase/undo/UNDO_20261219111400_*.sql.

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, label, category, unit) values
  ('social_carousel_max', '30'::jsonb, false, false, 'Most slides in one post.', 'integer', 1, 100, 'Posts: slides per carousel', 'Social', 'slides'),
  ('social_pinned_posts_max', '3'::jsonb, false, false, 'Most posts a member can pin to the top of their page.', 'integer', 0, 20, 'Posts: pins per page', 'Social', 'posts'),
  ('social_restore_days', '30'::jsonb, false, false, 'Days a deleted post can be restored.', 'integer', 1, 365, 'Posts: restore window', 'Social', 'days')
on conflict (key) do nothing;
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('social_polls', true, false, 'Polls in posts. Off: no new polls; old ones still show.'),
  ('social_collabs', true, false, 'Co-authored posts. Off: no new collab invites.'),
  ('social_reposts', true, false, 'Quote reposts. Off: Repost hidden.')
on conflict (key) do nothing;

alter table horsegpt.posts add column pinned_at timestamptz;
alter table horsegpt.posts add column alt_text text check (alt_text is null or char_length(alt_text) <= 1000);
alter table horsegpt.posts add column listing_ref uuid;
alter table horsegpt.posts add column quote_of uuid references horsegpt.posts (id) on delete set null;
create index posts_quote_of on horsegpt.posts (quote_of);
grant insert (status, alt_text, listing_ref, quote_of) on horsegpt.posts to authenticated;
grant update (status, deleted_at, pinned_at, alt_text, listing_ref) on horsegpt.posts to authenticated;
create index posts_author_pinned on horsegpt.posts (author, pinned_at) where pinned_at is not null;

create table horsegpt.post_slides (
  post_id uuid not null references horsegpt.posts (id) on delete cascade,
  position integer not null check (position >= 1),
  media_path text not null check (char_length(media_path) between 3 and 400),
  caption text check (char_length(caption) <= 500),
  alt_text text check (char_length(alt_text) <= 500),
  primary key (post_id, position)
);
create table horsegpt.polls (
  post_id uuid primary key references horsegpt.posts (id) on delete cascade,
  question text not null check (char_length(btrim(question)) between 2 and 200),
  options text[] not null check (cardinality(options) between 2 and 10),
  multi boolean not null default false,
  closes_at timestamptz
);
create table horsegpt.poll_votes (
  post_id uuid not null references horsegpt.polls (post_id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  option_index integer not null check (option_index between 0 and 9),
  voted_at timestamptz not null default now(),
  primary key (post_id, user_id, option_index)
);
create table horsegpt.post_authors (
  post_id uuid not null references horsegpt.posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  invited_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create table horsegpt.post_edits (
  id bigint generated always as identity primary key,
  post_id uuid not null references horsegpt.posts (id) on delete cascade,
  body_before text,
  edited_at timestamptz not null default now()
);
create index post_edits_post on horsegpt.post_edits (post_id, edited_at desc);

-- Can the caller see this post (same rule as the feed)?
create function horsegpt.social_post_seen(p_post uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.posts p where p.id = p_post
    and (p.author = (select auth.uid())
         or (p.deleted_at is null and p.status = 'live' and horsegpt.post_visible(p.author, p.audience, p.team_profile_id, p.hidden_at))));
$$;
alter function horsegpt.social_post_seen(uuid) owner to postgres;
grant execute on function horsegpt.social_post_seen(uuid) to authenticated;

create function horsegpt.social_post_author(p_post uuid) returns uuid
  language sql stable security definer set search_path = '' as $$ select p.author from horsegpt.posts p where p.id = p_post; $$;
alter function horsegpt.social_post_author(uuid) owner to postgres;
grant execute on function horsegpt.social_post_author(uuid) to authenticated;

-- Limits from settings, switches, and the edit log.
create function horsegpt.posts_rich_rules() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if new.pinned_at is not null and (tg_op = 'INSERT' or old.pinned_at is null)
     and (select count(*) from horsegpt.posts p where p.author = new.author and p.pinned_at is not null and p.id <> new.id) >= horsegpt.social_setting_int('social_pinned_posts_max') then
    raise exception 'HG_PIN_LIMIT: unpin a post first' using errcode = '22023';
  end if;
  if new.quote_of is not null and (tg_op = 'INSERT' or old.quote_of is distinct from new.quote_of) and not horsegpt.social_switch_on('social_reposts') then
    raise exception 'HG_OFF: reposts are switched off' using errcode = '22023';
  end if;
  if tg_op = 'UPDATE' and old.deleted_at is not null and new.deleted_at is null
     and old.deleted_at < now() - make_interval(days => horsegpt.social_setting_int('social_restore_days')) then
    raise exception 'HG_TOO_LATE: this post is past its restore window' using errcode = '22023';
  end if;
  if tg_op = 'UPDATE' and old.body is distinct from new.body then
    insert into horsegpt.post_edits (post_id, body_before) values (old.id, old.body);
  end if;
  return new;
end $$;
alter function horsegpt.posts_rich_rules() owner to postgres;
create trigger posts_rich_rules before insert or update on horsegpt.posts for each row execute function horsegpt.posts_rich_rules();

create function horsegpt.post_slides_limit() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if new.position > horsegpt.social_setting_int('social_carousel_max') then
    raise exception 'HG_TOO_MANY: up to % slides', horsegpt.social_setting_int('social_carousel_max') using errcode = '22023';
  end if;
  return new;
end $$;
alter function horsegpt.post_slides_limit() owner to postgres;
create trigger post_slides_limit before insert or update on horsegpt.post_slides for each row execute function horsegpt.post_slides_limit();

alter table horsegpt.post_slides owner to postgres;
alter table horsegpt.polls owner to postgres;
alter table horsegpt.poll_votes owner to postgres;
alter table horsegpt.post_authors owner to postgres;
alter table horsegpt.post_edits owner to postgres;
alter table horsegpt.post_slides enable row level security;
alter table horsegpt.polls enable row level security;
alter table horsegpt.poll_votes enable row level security;
alter table horsegpt.post_authors enable row level security;
alter table horsegpt.post_edits enable row level security;
alter table horsegpt.post_slides force row level security;
alter table horsegpt.polls force row level security;
alter table horsegpt.poll_votes force row level security;
alter table horsegpt.post_authors force row level security;
alter table horsegpt.post_edits force row level security;
revoke all on horsegpt.post_slides, horsegpt.polls, horsegpt.poll_votes, horsegpt.post_authors, horsegpt.post_edits from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.post_slides, horsegpt.polls, horsegpt.post_authors to authenticated;
grant select, insert, delete on horsegpt.poll_votes to authenticated;
grant select on horsegpt.post_edits to authenticated;
grant all on horsegpt.post_slides, horsegpt.polls, horsegpt.poll_votes, horsegpt.post_authors, horsegpt.post_edits to service_role;

create policy post_slides_read on horsegpt.post_slides for select to authenticated using (horsegpt.social_post_seen(post_id));
create policy post_slides_write on horsegpt.post_slides for all to authenticated
  using (horsegpt.social_post_author(post_id) = (select auth.uid()))
  with check (horsegpt.social_post_author(post_id) = (select auth.uid()) and split_part(media_path, '/', 1) = (select auth.uid())::text);
create policy polls_read on horsegpt.polls for select to authenticated using (horsegpt.social_post_seen(post_id));
create policy polls_write on horsegpt.polls for all to authenticated
  using (horsegpt.social_post_author(post_id) = (select auth.uid()))
  with check (horsegpt.social_post_author(post_id) = (select auth.uid()) and horsegpt.social_switch_on('social_polls'));
create policy poll_votes_read on horsegpt.poll_votes for select to authenticated using (horsegpt.social_post_seen(post_id));
create policy poll_votes_write on horsegpt.poll_votes for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and horsegpt.social_post_seen(post_id)
              and exists (select 1 from horsegpt.polls q where q.post_id = poll_votes.post_id and (q.closes_at is null or q.closes_at > now())
                          and option_index < cardinality(q.options)));
create policy post_authors_read on horsegpt.post_authors for select to authenticated using (horsegpt.social_post_seen(post_id) or user_id = (select auth.uid()));
create policy post_authors_invite on horsegpt.post_authors for insert to authenticated
  with check (horsegpt.social_post_author(post_id) = (select auth.uid()) and status = 'pending' and user_id <> (select auth.uid())
              and horsegpt.social_switch_on('social_collabs') and not horsegpt.blocked_either(user_id));
create policy post_authors_answer on horsegpt.post_authors for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and status in ('accepted', 'declined'));
create policy post_authors_remove on horsegpt.post_authors for delete to authenticated
  using (user_id = (select auth.uid()) or horsegpt.social_post_author(post_id) = (select auth.uid()));
create policy post_edits_read on horsegpt.post_edits for select to authenticated using (horsegpt.social_post_seen(post_id));

-- One vote per member unless the poll allows several.
create function horsegpt.poll_vote_rules() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if not (select q.multi from horsegpt.polls q where q.post_id = new.post_id)
     and exists (select 1 from horsegpt.poll_votes v where v.post_id = new.post_id and v.user_id = new.user_id) then
    raise exception 'HG_VOTED: you already voted; take your vote back to change it' using errcode = '22023';
  end if;
  return new;
end $$;
alter function horsegpt.poll_vote_rules() owner to postgres;
create trigger poll_vote_rules before insert on horsegpt.poll_votes for each row execute function horsegpt.poll_vote_rules();

-- Poll results: counts per option (everyone who can see the post sees them).
create function horsegpt.poll_results(p_post uuid) returns table (option_index integer, votes integer, mine boolean)
  language sql stable security definer set search_path = '' as $$
  select g.i - 1, (select count(*)::int from horsegpt.poll_votes v where v.post_id = p_post and v.option_index = g.i - 1),
         exists (select 1 from horsegpt.poll_votes v where v.post_id = p_post and v.option_index = g.i - 1 and v.user_id = (select auth.uid()))
  from horsegpt.polls q, generate_series(1, cardinality(q.options)) g(i)
  where q.post_id = p_post and horsegpt.social_post_seen(p_post)
  order by g.i;
$$;
alter function horsegpt.poll_results(uuid) owner to postgres;
revoke all on function horsegpt.poll_results(uuid) from public, anon;
grant execute on function horsegpt.poll_results(uuid) to authenticated;

-- The feed leaves out drafts, archived and deleted posts (the author still sees their own drafts and archive).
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
      else false end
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
           end desc nulls last,
           p.created_at desc
  limit greatest(1, least(coalesce(p_limit, 20), 100));
$$;
