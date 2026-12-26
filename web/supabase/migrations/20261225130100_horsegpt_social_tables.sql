-- What the social feed keeps: more about a post and a comment, and ten new tables, each readable only by the member it belongs to.
-- A post that isn't a plain live post (a story, a page's post, a group's, a draft, one for friends or a list) is stored with audience only_me and says who
-- it is really for in circle, so every older rule keeps it closed and only horsegpt.post_open can show it.
-- Undo: supabase/undo/UNDO_20261225130100_horsegpt_social_tables.sql
alter table horsegpt.posts
  add column if not exists kind text not null default 'post' check (kind in ('post', 'story')),
  add column if not exists state text not null default 'live' check (state in ('live', 'draft', 'scheduled', 'waiting', 'archived', 'deleted')),
  add column if not exists circle text check (circle in ('everyone', 'followers', 'friends', 'list', 'team', 'group', 'only_me')),
  add column if not exists circle_ref uuid,
  add column if not exists group_id uuid references horsegpt.groups (id) on delete cascade,
  add column if not exists as_profile uuid references horsegpt.profiles (id) on delete cascade,
  add column if not exists quote_of uuid references horsegpt.posts (id) on delete set null,
  add column if not exists publish_at timestamptz,
  add column if not exists expires_at timestamptz,
  add column if not exists state_at timestamptz,
  add column if not exists state_before text, -- what an archived or deleted post was, so it comes back as that
  add column if not exists pinned_at timestamptz,
  add column if not exists edited_at timestamptz,
  add column if not exists highlight text check (char_length(highlight) between 1 and 40),
  add column if not exists place text check (char_length(place) between 1 and 80),
  add column if not exists alts text[] not null default '{}' check (cardinality(alts) <= 10),
  add column if not exists topics text[] not null default '{}',
  add column if not exists who_comments text not null default 'everyone' check (who_comments in ('everyone', 'followers', 'friends', 'nobody')),
  add column if not exists hide_counts boolean not null default false,
  add column if not exists poll_options text[] check (cardinality(poll_options) between 2 and 10),
  add column if not exists poll_ends_at timestamptz;
create index if not exists posts_topics_idx on horsegpt.posts using gin (topics);
create index if not exists posts_words_idx on horsegpt.posts using gin (to_tsvector('simple', coalesce(body, '')));
create index if not exists posts_group_idx on horsegpt.posts (group_id, created_at desc) where group_id is not null;
create index if not exists posts_page_idx on horsegpt.posts (as_profile, created_at desc) where as_profile is not null;
create index if not exists posts_quote_idx on horsegpt.posts (quote_of) where quote_of is not null;
create index if not exists posts_due_idx on horsegpt.posts (publish_at) where state = 'scheduled';
create index if not exists posts_bin_idx on horsegpt.posts (state_at) where state = 'deleted';
create index if not exists posts_story_idx on horsegpt.posts (author, expires_at desc) where kind = 'story';

alter table horsegpt.post_comments
  add column if not exists parent_id uuid references horsegpt.post_comments (id) on delete cascade,
  add column if not exists photo text check (char_length(photo) <= 400),
  add column if not exists pinned_at timestamptz,
  add column if not exists edited_at timestamptz,
  add column if not exists tucked_at timestamptz;
create index if not exists post_comments_parent_idx on horsegpt.post_comments (parent_id) where parent_id is not null;

alter table horsegpt.groups
  add column if not exists rules text check (char_length(rules) <= 2000),
  add column if not exists join_questions text[] not null default '{}' check (cardinality(join_questions) <= 10),
  add column if not exists approve_posts boolean not null default false,
  add column if not exists block_links boolean not null default false,
  add column if not exists parent_id uuid references horsegpt.groups (id) on delete set null;
create index if not exists groups_parent_idx on horsegpt.groups (parent_id) where parent_id is not null;
alter table horsegpt.group_members add column if not exists answers text[] not null default '{}';

create table if not exists horsegpt.social_prefs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  audience text not null default 'followers' check (audience in ('everyone', 'followers', 'friends', 'only_me')),
  who_comments text not null default 'everyone' check (who_comments in ('everyone', 'followers', 'friends', 'nobody')),
  hide_counts boolean not null default false,
  play_next boolean not null default false,
  updated_at timestamptz not null default now()
);
create table if not exists horsegpt.social_lists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  is_inner boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index if not exists social_lists_inner_uidx on horsegpt.social_lists (owner_id) where is_inner;
create unique index if not exists social_lists_name_uidx on horsegpt.social_lists (owner_id, lower(btrim(name)));
create table if not exists horsegpt.social_list_people (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references horsegpt.social_lists (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  added_at timestamptz not null default now(),
  unique (list_id, user_id)
);
create index if not exists social_list_people_user_idx on horsegpt.social_list_people (user_id);
create table if not exists horsegpt.post_saves (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  post_id uuid not null references horsegpt.posts (id) on delete cascade,
  folder text not null default 'Saved' check (char_length(btrim(folder)) between 1 and 40),
  saved_at timestamptz not null default now(),
  unique (user_id, post_id)
);
create index if not exists post_saves_post_idx on horsegpt.post_saves (post_id);
create table if not exists horsegpt.post_votes (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references horsegpt.posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  choice smallint not null check (choice >= 1),
  voted_at timestamptz not null default now(),
  unique (post_id, user_id)
);
create index if not exists post_votes_user_idx on horsegpt.post_votes (user_id);
create table if not exists horsegpt.post_views (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references horsegpt.posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  times integer not null default 1,
  seconds integer not null default 0 check (seconds >= 0),
  finished boolean not null default false,
  watched boolean not null default false,
  unique (post_id, user_id)
);
create index if not exists post_views_user_idx on horsegpt.post_views (user_id, last_at desc);
create table if not exists horsegpt.post_edits (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references horsegpt.posts (id) on delete cascade,
  body text,
  circle text not null,
  circle_ref uuid,
  group_id uuid,
  replaced_at timestamptz not null default now()
);
create index if not exists post_edits_post_idx on horsegpt.post_edits (post_id, replaced_at desc);
create table if not exists horsegpt.comment_likes (
  id uuid primary key default gen_random_uuid(),
  comment_id uuid not null references horsegpt.post_comments (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  liked_at timestamptz not null default now(),
  unique (comment_id, user_id)
);
create index if not exists comment_likes_user_idx on horsegpt.comment_likes (user_id);
create table if not exists horsegpt.feed_choices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  choice text not null check (choice in ('not_for_me', 'snooze', 'hide', 'restrict', 'favorite', 'follow_topic', 'more_topic', 'less_topic')),
  target_kind text not null check (target_kind in ('post', 'member', 'profile', 'topic')),
  target text not null check (char_length(target) between 1 and 60),
  until timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, choice, target_kind, target)
);

create table if not exists horsegpt.follow_contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  profile_id uuid not null references horsegpt.profiles (id) on delete cascade,
  shared_at timestamptz not null default clock_timestamp(),
  unique (user_id, profile_id)
);
create index if not exists follow_contacts_profile_idx on horsegpt.follow_contacts (profile_id);

alter table horsegpt.follow_contacts enable row level security;
alter table horsegpt.follow_contacts force row level security;
alter table horsegpt.social_prefs enable row level security;
alter table horsegpt.social_prefs force row level security;
alter table horsegpt.social_lists enable row level security;
alter table horsegpt.social_lists force row level security;
alter table horsegpt.social_list_people enable row level security;
alter table horsegpt.social_list_people force row level security;
alter table horsegpt.post_saves enable row level security;
alter table horsegpt.post_saves force row level security;
alter table horsegpt.post_votes enable row level security;
alter table horsegpt.post_votes force row level security;
alter table horsegpt.post_views enable row level security;
alter table horsegpt.post_views force row level security;
alter table horsegpt.post_edits enable row level security;
alter table horsegpt.post_edits force row level security;
alter table horsegpt.comment_likes enable row level security;
alter table horsegpt.comment_likes force row level security;
alter table horsegpt.feed_choices enable row level security;
alter table horsegpt.feed_choices force row level security;

-- A member reads only their own rows. Who voted, saved, watched or was put on a list is never readable by anybody else; screens get counts from functions.
create policy follow_contacts_mine on horsegpt.follow_contacts for select to authenticated using (user_id = (select auth.uid()));
create policy social_prefs_mine on horsegpt.social_prefs for select to authenticated using (user_id = (select auth.uid()));
create policy social_lists_mine on horsegpt.social_lists for select to authenticated using (owner_id = (select auth.uid()));
create policy social_list_people_mine on horsegpt.social_list_people for select to authenticated
  using (exists (select 1 from horsegpt.social_lists l where l.id = list_id and l.owner_id = (select auth.uid())));
create policy post_saves_mine on horsegpt.post_saves for select to authenticated using (user_id = (select auth.uid()));
create policy post_votes_mine on horsegpt.post_votes for select to authenticated using (user_id = (select auth.uid()));
create policy post_views_mine on horsegpt.post_views for select to authenticated using (user_id = (select auth.uid()));
create policy comment_likes_mine on horsegpt.comment_likes for select to authenticated using (user_id = (select auth.uid()));
create policy feed_choices_mine on horsegpt.feed_choices for select to authenticated using (user_id = (select auth.uid()));

revoke all on horsegpt.social_prefs, horsegpt.social_lists, horsegpt.social_list_people, horsegpt.post_saves, horsegpt.post_votes, horsegpt.post_views,
  horsegpt.post_edits, horsegpt.comment_likes, horsegpt.feed_choices, horsegpt.follow_contacts from public, anon, authenticated;
grant select on horsegpt.social_prefs, horsegpt.social_lists, horsegpt.social_list_people, horsegpt.post_saves, horsegpt.post_votes, horsegpt.post_views,
  horsegpt.comment_likes, horsegpt.feed_choices, horsegpt.follow_contacts to authenticated;
grant select (id, post_id, body, replaced_at) on horsegpt.post_edits to authenticated;
grant select, insert, update, delete on horsegpt.social_prefs, horsegpt.social_lists, horsegpt.social_list_people, horsegpt.post_saves, horsegpt.post_votes,
  horsegpt.post_views, horsegpt.post_edits, horsegpt.comment_likes, horsegpt.feed_choices, horsegpt.follow_contacts to service_role;

comment on table horsegpt.follow_contacts is 'Pages a follower said yes to sharing their contact with. It holds no contact details, and a yes older than the follow counts for nothing.';
comment on table horsegpt.social_prefs is 'What a member picked once for every post: who sees it, who comments, hidden counts, and whether videos move on by themselves.';
comment on table horsegpt.social_lists is 'A member''s own lists of people, Inner Circle included. Nobody is told they are on one.';
comment on table horsegpt.social_list_people is 'Who is on a member''s list.';
comment on table horsegpt.post_saves is 'Posts a member saved, and the folder each is in.';
comment on table horsegpt.post_votes is 'One vote per member on a post''s poll. Others see only the totals.';
comment on table horsegpt.post_views is 'Which posts a member has seen, for the caught-up line, watch history, story viewers and the poster''s numbers.';
comment on table horsegpt.post_edits is 'What a post said before each edit, and who it was for then. Shown behind Edited to the people it was for.';
comment on table horsegpt.comment_likes is 'Who liked a comment.';
comment on table horsegpt.feed_choices is 'What a member asked their feed to do: snooze, hide or restrict somebody, follow a hashtag, more or less of one, not interested.';

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('social_prefs', 'id', '{id}', 'post_media_content', 'social_pref', null, null, 'user_id', 'belongs_to', true, true, 'A member''s posting choices, made a node when first looked up'),
  ('social_lists', 'id', '{id}', 'post_media_content', 'social_list', null, null, 'owner_id', 'belongs_to', true, true, 'A member''s own list of people, made a node when first looked up'),
  ('social_list_people', 'id', '{id}', 'post_media_content', 'social_list_person', null, null, null, 'belongs_to', true, true, 'Somebody on a list, made a node when first looked up'),
  ('post_saves', 'id', '{id}', 'post_media_content', 'post_save', null, null, 'user_id', 'belongs_to', true, true, 'A saved post, made a node when first looked up'),
  ('post_votes', 'id', '{id}', 'post_media_content', 'post_vote', null, null, 'user_id', 'belongs_to', true, true, 'A vote in a poll, made a node when first looked up'),
  ('post_views', 'id', '{id}', 'post_media_content', 'post_view', null, null, 'user_id', 'belongs_to', true, true, 'A post a member saw, made a node when first looked up'),
  ('post_edits', 'id', '{id}', 'post_media_content', 'post_edit', null, null, null, 'belongs_to', true, true, 'What a post said before, made a node when first looked up'),
  ('comment_likes', 'id', '{id}', 'post_media_content', 'comment_like', null, null, 'user_id', 'belongs_to', true, true, 'A like on a comment, made a node when first looked up'),
  ('follow_contacts', 'id', '{id}', 'post_media_content', 'follow_contact', null, null, 'user_id', 'belongs_to', true, true, 'A yes to sharing contact with a page, made a node when first looked up'),
  ('feed_choices', 'id', '{id}', 'post_media_content', 'feed_choice', null, null, 'user_id', 'belongs_to', true, true, 'A choice for a member''s feed, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger social_prefs_node after delete on horsegpt.social_prefs for each row execute function core.sync_node_trigger();
create trigger social_lists_node after delete on horsegpt.social_lists for each row execute function core.sync_node_trigger();
create trigger social_list_people_node after delete on horsegpt.social_list_people for each row execute function core.sync_node_trigger();
create trigger post_saves_node after delete on horsegpt.post_saves for each row execute function core.sync_node_trigger();
create trigger post_votes_node after delete on horsegpt.post_votes for each row execute function core.sync_node_trigger();
create trigger post_views_node after delete on horsegpt.post_views for each row execute function core.sync_node_trigger();
create trigger post_edits_node after delete on horsegpt.post_edits for each row execute function core.sync_node_trigger();
create trigger comment_likes_node after delete on horsegpt.comment_likes for each row execute function core.sync_node_trigger();
create trigger follow_contacts_node after delete on horsegpt.follow_contacts for each row execute function core.sync_node_trigger();
create trigger feed_choices_node after delete on horsegpt.feed_choices for each row execute function core.sync_node_trigger();
