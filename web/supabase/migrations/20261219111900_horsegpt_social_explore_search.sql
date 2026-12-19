-- Corral W35 (Phase 3 Track A): Explore and post search.
--   posts_search_text (a word index on the post text), social_search_posts (posts the caller may see that
--   match, with a highlighted snippet and a link id; the AI uses the same function through Corral's server door
--   so its answers link to real posts), social_popular (most reactions and comments in the Admin's window) and
--   post_searches (my recent searches, which I can clear). Explore has an Admin switch (social_explore).
-- Additive only. Undo: supabase/undo/UNDO_20261219111900_*.sql.

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, label, category, unit) values
  ('social_popular_days', '7'::jsonb, false, false, 'Days of posts counted for Explore popular posts.', 'integer', 1, 90, 'Explore: popular window', 'Social', 'days'),
  ('social_popular_count', '12'::jsonb, false, false, 'How many popular posts Explore shows.', 'integer', 1, 50, 'Explore: popular posts shown', 'Social', 'posts'),
  ('social_recent_searches', '10'::jsonb, false, false, 'How many of my recent searches Explore lists.', 'integer', 1, 50, 'Explore: recent searches shown', 'Social', 'searches'),
  ('social_search_results', '20'::jsonb, false, false, 'Most posts one search returns per page.', 'integer', 1, 100, 'Explore: search results per page', 'Social', 'posts')
on conflict (key) do nothing;
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('social_explore', true, false, 'Explore page with post search and popular posts. Off: Explore hidden.')
on conflict (key) do nothing;

-- A word index on the post text itself, not a stored column: adding a stored column rewrites the whole table,
-- which the pipeline refuses. Search below uses the same expression so the index is used.
create index posts_search_text on horsegpt.posts using gin (to_tsvector('simple', coalesce(body, '')));

create table horsegpt.post_searches (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  q text not null check (char_length(btrim(q)) between 1 and 200),
  searched_at timestamptz not null default now()
);
create index post_searches_owner on horsegpt.post_searches (owner, searched_at desc);
alter table horsegpt.post_searches enable row level security;
grant select, insert, delete on horsegpt.post_searches to authenticated;
create policy post_searches_owner on horsegpt.post_searches for all to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));

-- Can the caller read this post in a list (live, not deleted, audience and share rules, not hidden, not blocked)?
create function horsegpt.social_post_listable(p_post uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.posts p where p.id = p_post
    and p.deleted_at is null and p.status = 'live' and p.hidden_at is null
    and horsegpt.post_visible(p.author, p.audience, p.team_profile_id, p.hidden_at)
    and horsegpt.post_share_row_ok(p.author, p.friends_only, p.share_list));
$$;
alter function horsegpt.social_post_listable(uuid) owner to postgres;
grant execute on function horsegpt.social_post_listable(uuid) to authenticated;

create function horsegpt.social_search_posts(p_q text, p_limit integer default 20, p_before timestamptz default null)
  returns table (id uuid, author uuid, author_name text, snippet text, created_at timestamptz)
  language sql stable security definer set search_path = '' as $$
  with q as (select websearch_to_tsquery('simple', left(coalesce(p_q, ''), 200)) as tsq)
  select p.id, p.author, coalesce(horsegpt.display_name(p.author), 'Member'),
         ts_headline('simple', coalesce(p.body, ''), q.tsq, 'StartSel=<<, StopSel=>>, MaxWords=30, MinWords=10'),
         p.created_at
  from horsegpt.posts p, q
  where horsegpt.is_member() and numnode(q.tsq) > 0 and to_tsvector('simple', coalesce(p.body, '')) @@ q.tsq
    and p.created_at < coalesce(p_before, 'infinity'::timestamptz)
    and horsegpt.social_post_listable(p.id)
  order by ts_rank(to_tsvector('simple', coalesce(p.body, '')), q.tsq) desc, p.created_at desc
  limit greatest(1, least(coalesce(p_limit, 20), 100));
$$;
alter function horsegpt.social_search_posts(text, integer, timestamptz) owner to postgres;
grant execute on function horsegpt.social_search_posts(text, integer, timestamptz) to authenticated;

create function horsegpt.social_popular(p_days integer default 7, p_limit integer default 12)
  returns table (id uuid, score integer)
  language sql stable security definer set search_path = '' as $$
  select p.id, ((select count(*) from horsegpt.post_reactions r where r.post_id = p.id)
              + (select count(*) from horsegpt.post_comments c where c.post_id = p.id and c.hidden_at is null))::int as score
  from horsegpt.posts p
  where horsegpt.is_member() and coalesce((select f.enabled from horsegpt.feature_flags f where f.key = 'social_explore'), true)
    and p.created_at > now() - make_interval(days => greatest(1, coalesce(p_days, 7)))
    and horsegpt.social_post_listable(p.id)
  order by score desc, p.created_at desc
  limit greatest(1, least(coalesce(p_limit, 12), 50));
$$;
alter function horsegpt.social_popular(integer, integer) owner to postgres;
grant execute on function horsegpt.social_popular(integer, integer) to authenticated;
