-- What a post can carry beyond its words and photos, lives, series and podcasts, friend requests, context notes, boosts, links and time spent.
-- Every new table is readable only by the member its rows belong to; screens get the rest from functions that check who may see the post.
-- Undo: supabase/undo/UNDO_20261227010100_horsegpt_social_more_tables.sql

-- Groups: for paying members only, posts without a name, and topics. Group members can keep a group at the top.
alter table horsegpt.groups
  add column if not exists members_only boolean not null default false,
  add column if not exists allow_anonymous boolean not null default false,
  add column if not exists topics text[] not null default '{}' check (cardinality(topics) <= 50);
alter table horsegpt.group_members add column if not exists kept_on_top boolean not null default false;
alter table horsegpt.social_prefs add column if not exists break_minutes integer not null default 0 check (break_minutes between 0 and 600);

create table if not exists horsegpt.post_sets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('series', 'podcast', 'folder')),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  about text check (char_length(about) <= 1000),
  created_at timestamptz not null default now()
);
create unique index if not exists post_sets_name_uidx on horsegpt.post_sets (owner_id, kind, lower(btrim(name)));
create table if not exists horsegpt.post_set_items (
  id uuid primary key default gen_random_uuid(),
  set_id uuid not null references horsegpt.post_sets (id) on delete cascade,
  post_id uuid not null references horsegpt.posts (id) on delete cascade,
  added_by uuid references auth.users (id) on delete set null,
  added_at timestamptz not null default clock_timestamp(),
  unique (set_id, post_id)
);
create index if not exists post_set_items_post_idx on horsegpt.post_set_items (post_id);
create index if not exists post_set_items_by_idx on horsegpt.post_set_items (added_by);
create table if not exists horsegpt.post_set_people (
  id uuid primary key default gen_random_uuid(),
  set_id uuid not null references horsegpt.post_sets (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  -- 'left' and 'no' are their own answer: they are asked once before they are back on it. 'out' was the owner's.
  said text not null default 'yes' check (said in ('yes', 'left', 'asked', 'no', 'out')),
  added_at timestamptz not null default now(),
  unique (set_id, user_id)
);
create index if not exists post_set_people_user_idx on horsegpt.post_set_people (user_id);

-- One row beside a post that carries more than words and up to ten photos.
create table if not exists horsegpt.post_extras (
  id uuid primary key default gen_random_uuid(),
  -- Looked at when all is said and done: one removal can empty two of the links below on a line that is going away itself.
  post_id uuid not null unique references horsegpt.posts (id) on delete cascade deferrable initially deferred,
  members_only boolean not null default false,
  anonymous boolean not null default false,
  made_with_ai boolean not null default false,
  no_remix boolean not null default false,
  recommends boolean not null default false,
  topic text check (char_length(topic) between 1 and 40),
  tone text check (tone in ('sand', 'teal', 'gold', 'ink')),
  more_media text[] not null default '{}' check (cardinality(more_media) <= 100),
  more_alts text[] not null default '{}' check (cardinality(more_alts) <= 100),
  captions text[] not null default '{}' check (cardinality(captions) <= 110),
  file_path text check (char_length(file_path) <= 400),
  file_kind text check (file_kind in ('sound', 'video', 'document')),
  file_name text check (char_length(file_name) <= 120),
  file_seconds integer check (file_seconds between 0 and 360000),
  clip jsonb check (jsonb_typeof(clip) = 'object' and pg_column_size(clip) <= 60000),
  sound_path text check (char_length(sound_path) <= 400),
  sound_of uuid references horsegpt.posts (id) on delete set null,
  beside uuid references horsegpt.posts (id) on delete set null,
  beside_how text check (beside_how in ('side', 'after')),
  listing_id uuid references horsegpt.listings (id) on delete set null,
  paid_with text check (char_length(paid_with) between 1 and 80),
  paid_with_page uuid references horsegpt.profiles (id) on delete set null,
  sticker jsonb check (jsonb_typeof(sticker) = 'object' and pg_column_size(sticker) <= 2000),
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  check ((file_path is null) = (file_kind is null)),
  check ((lat is null) = (lng is null))
);
create index if not exists post_extras_file_idx on horsegpt.post_extras (file_path) where file_path is not null;
create index if not exists post_extras_sound_idx on horsegpt.post_extras (sound_path) where sound_path is not null;
create index if not exists post_extras_sound_of_idx on horsegpt.post_extras (sound_of) where sound_of is not null;
create index if not exists post_extras_beside_idx on horsegpt.post_extras (beside) where beside is not null;
create index if not exists post_extras_listing_idx on horsegpt.post_extras (listing_id) where listing_id is not null;
create index if not exists post_extras_paid_page_idx on horsegpt.post_extras (paid_with_page) where paid_with_page is not null;
create index if not exists post_extras_place_idx on horsegpt.post_extras (lat, lng) where lat is not null;
create index if not exists post_extras_media_idx on horsegpt.post_extras using gin (more_media);

-- Lives: the post holds the words, who may see it, the chat and the reactions; this says when it runs and what plays.
create table if not exists horsegpt.post_lives (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null unique references horsegpt.posts (id) on delete cascade,
  kind text not null default 'video' check (kind in ('video', 'sound', 'together')),
  state text not null default 'soon' check (state in ('soon', 'live', 'ended')),
  link text check (link ~ '^https://[^[:space:]<>"]+$' and char_length(link) <= 400),
  questions boolean not null default false,
  starts_at timestamptz not null default now(),
  started_at timestamptz,
  ended_at timestamptz
);
create index if not exists post_lives_state_idx on horsegpt.post_lives (state, starts_at);
-- People with a part in a post: who wrote it together, who talks on a live, who keeps its chat in order, who wants a reminder.
create table if not exists horsegpt.post_people (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references horsegpt.posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  part text not null check (part in ('coauthor', 'host', 'speaker', 'moderator', 'remind')),
  said text not null default 'asked' check (said in ('asked', 'yes', 'no')),
  stream_id text check (char_length(stream_id) <= 100),
  watch_url text check (watch_url ~ '^https://[^[:space:]<>"]+$' and char_length(watch_url) <= 400),
  added_at timestamptz not null default now(),
  unique (post_id, user_id, part)
);
create index if not exists post_people_user_idx on horsegpt.post_people (user_id, part);
-- One stream belongs to one person on one live.
create unique index if not exists post_people_stream_uidx on horsegpt.post_people (stream_id) where stream_id is not null;

create table if not exists horsegpt.friend_asks (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references auth.users (id) on delete cascade,
  to_id uuid not null references auth.users (id) on delete cascade,
  asked_at timestamptz not null default now(),
  -- 'taken_back' keeps the row, so a request taken back still counts toward the day's limit.
  answered text check (answered in ('yes', 'no', 'taken_back')),
  unique (from_id, to_id),
  check (from_id <> to_id)
);
create index if not exists friend_asks_to_idx on horsegpt.friend_asks (to_id) where answered is null;

create table if not exists horsegpt.post_notes (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references horsegpt.posts (id) on delete cascade,
  author uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 500),
  source_url text check (source_url ~ '^https://[^[:space:]<>"]+$' and char_length(source_url) <= 400),
  created_at timestamptz not null default now(),
  hidden_at timestamptz,
  unique (post_id, author)
);
create index if not exists post_notes_author_idx on horsegpt.post_notes (author);
create table if not exists horsegpt.post_note_votes (
  id uuid primary key default gen_random_uuid(),
  note_id uuid not null references horsegpt.post_notes (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  helpful boolean not null,
  voted_at timestamptz not null default now(),
  unique (note_id, user_id)
);
create index if not exists post_note_votes_user_idx on horsegpt.post_note_votes (user_id);

create table if not exists horsegpt.post_boosts (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references horsegpt.posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  boosted_at timestamptz not null default now(),
  unique (post_id, user_id)
);
create index if not exists post_boosts_user_idx on horsegpt.post_boosts (user_id, boosted_at desc);

-- Links and buttons a member shows on their page, or a page on its own.
create table if not exists horsegpt.social_links (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  profile_id uuid references horsegpt.profiles (id) on delete cascade,
  kind text not null default 'link' check (kind in ('link', 'book', 'enter', 'buy', 'call')),
  label text not null check (char_length(btrim(label)) between 1 and 40),
  url text not null check (url ~ '^(https://[^[:space:]<>"]+|tel:[+0-9]{7,16})$' and char_length(url) <= 400),
  place smallint not null default 0
);
create index if not exists social_links_owner_idx on horsegpt.social_links (owner_id);
create index if not exists social_links_profile_idx on horsegpt.social_links (profile_id) where profile_id is not null;

create table if not exists horsegpt.social_days (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  on_day date not null default current_date,
  seconds integer not null default 0 check (seconds between 0 and 86400),
  unique (user_id, on_day)
);

alter table horsegpt.post_sets enable row level security;
alter table horsegpt.post_sets force row level security;
alter table horsegpt.post_set_items enable row level security;
alter table horsegpt.post_set_items force row level security;
alter table horsegpt.post_set_people enable row level security;
alter table horsegpt.post_set_people force row level security;
alter table horsegpt.post_extras enable row level security;
alter table horsegpt.post_extras force row level security;
alter table horsegpt.post_lives enable row level security;
alter table horsegpt.post_lives force row level security;
alter table horsegpt.post_people enable row level security;
alter table horsegpt.post_people force row level security;
alter table horsegpt.friend_asks enable row level security;
alter table horsegpt.friend_asks force row level security;
alter table horsegpt.post_notes enable row level security;
alter table horsegpt.post_notes force row level security;
alter table horsegpt.post_note_votes enable row level security;
alter table horsegpt.post_note_votes force row level security;
alter table horsegpt.post_boosts enable row level security;
alter table horsegpt.post_boosts force row level security;
alter table horsegpt.social_links enable row level security;
alter table horsegpt.social_links force row level security;
alter table horsegpt.social_days enable row level security;
alter table horsegpt.social_days force row level security;
create policy post_sets_mine on horsegpt.post_sets for select to authenticated using (owner_id = (select auth.uid()));
create policy post_set_items_mine on horsegpt.post_set_items for select to authenticated using (exists (select 1 from horsegpt.post_sets s where s.id = set_id and s.owner_id = (select auth.uid())));
create policy post_set_people_mine on horsegpt.post_set_people for select to authenticated using (user_id = (select auth.uid()));
create policy post_extras_mine on horsegpt.post_extras for select to authenticated using (horsegpt.post_author(post_id) = (select auth.uid()));
create policy post_lives_mine on horsegpt.post_lives for select to authenticated using (horsegpt.post_author(post_id) = (select auth.uid()));
create policy post_people_mine on horsegpt.post_people for select to authenticated using (user_id = (select auth.uid()));
create policy friend_asks_mine on horsegpt.friend_asks for select to authenticated using ((select auth.uid()) in (from_id, to_id));
create policy post_notes_mine on horsegpt.post_notes for select to authenticated using (author = (select auth.uid()));
create policy post_note_votes_mine on horsegpt.post_note_votes for select to authenticated using (user_id = (select auth.uid()));
create policy post_boosts_mine on horsegpt.post_boosts for select to authenticated using (user_id = (select auth.uid()));
create policy social_links_mine on horsegpt.social_links for select to authenticated using (owner_id = (select auth.uid()));
create policy social_days_mine on horsegpt.social_days for select to authenticated using (user_id = (select auth.uid()));
revoke all on horsegpt.post_sets, horsegpt.post_set_items, horsegpt.post_set_people, horsegpt.post_extras, horsegpt.post_lives, horsegpt.post_people, horsegpt.friend_asks, horsegpt.post_notes, horsegpt.post_note_votes, horsegpt.post_boosts, horsegpt.social_links, horsegpt.social_days from public, anon, authenticated;
grant select on horsegpt.post_sets, horsegpt.post_set_items, horsegpt.post_set_people, horsegpt.post_extras, horsegpt.post_lives, horsegpt.post_people, horsegpt.friend_asks, horsegpt.post_notes, horsegpt.post_note_votes, horsegpt.post_boosts, horsegpt.social_links, horsegpt.social_days to authenticated;
grant select, insert, update, delete on horsegpt.post_sets, horsegpt.post_set_items, horsegpt.post_set_people, horsegpt.post_extras, horsegpt.post_lives, horsegpt.post_people, horsegpt.friend_asks, horsegpt.post_notes, horsegpt.post_note_votes, horsegpt.post_boosts, horsegpt.social_links, horsegpt.social_days to service_role;
comment on table horsegpt.post_sets is 'A series, a podcast or a folder of posts shared with others.';
comment on table horsegpt.post_set_items is 'Which posts are in a series, podcast or shared folder.';
comment on table horsegpt.post_set_people is 'Who else can add to a shared folder.';
comment on table horsegpt.post_extras is 'What a post carries beyond its words and first ten photos.';
comment on table horsegpt.post_lives is 'When a live runs and what plays. The post it belongs to holds who may see it.';
comment on table horsegpt.post_people is 'Who wrote a post together, talks on a live, keeps its chat in order, or wants a reminder.';
comment on table horsegpt.friend_asks is 'Friend requests. A yes makes both members follow each other.';
comment on table horsegpt.post_notes is 'Context members add to a public post.';
comment on table horsegpt.post_note_votes is 'Whether a member found a context note helpful.';
comment on table horsegpt.post_boosts is 'Free boosts members gave to posts.';
comment on table horsegpt.social_links is 'Links and buttons on a members or a pages posts part.';
comment on table horsegpt.social_days is 'How long a member had the feed open each day. Only they can read it.';
insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('post_sets', 'id', '{id}', 'post_media_content', 'post_set', null, null, 'owner_id', 'belongs_to', true, true, 'A series, podcast or shared folder, made a node when first looked up'),
  ('post_set_items', 'id', '{id}', 'post_media_content', 'post_set_item', null, null, 'added_by', 'belongs_to', true, true, 'A post in a series or folder, made a node when first looked up'),
  ('post_set_people', 'id', '{id}', 'post_media_content', 'post_set_person', null, null, 'user_id', 'belongs_to', true, true, 'Somebody on a shared folder, made a node when first looked up'),
  ('post_extras', 'id', '{id}', 'post_media_content', 'post_extra', null, null, null, 'belongs_to', true, true, 'What else a post carries, made a node when first looked up'),
  ('post_lives', 'id', '{id}', 'post_media_content', 'post_live', null, null, null, 'belongs_to', true, true, 'A live or audio room, made a node when first looked up'),
  ('post_people', 'id', '{id}', 'post_media_content', 'post_person', null, null, 'user_id', 'belongs_to', true, true, 'A part somebody has in a post, made a node when first looked up'),
  ('friend_asks', 'id', '{id}', 'post_media_content', 'friend_ask', null, null, 'from_id', 'belongs_to', true, true, 'A friend request, made a node when first looked up'),
  ('post_notes', 'id', '{id}', 'post_media_content', 'post_note', null, null, 'author', 'belongs_to', true, true, 'A context note, made a node when first looked up'),
  ('post_note_votes', 'id', '{id}', 'post_media_content', 'post_note_vote', null, null, 'user_id', 'belongs_to', true, true, 'A vote on a context note, made a node when first looked up'),
  ('post_boosts', 'id', '{id}', 'post_media_content', 'post_boost', null, null, 'user_id', 'belongs_to', true, true, 'A boost, made a node when first looked up'),
  ('social_links', 'id', '{id}', 'post_media_content', 'social_link', null, null, 'owner_id', 'belongs_to', true, true, 'A link on a page, made a node when first looked up'),
  ('social_days', 'id', '{id}', 'post_media_content', 'social_day', null, null, 'user_id', 'belongs_to', true, true, 'Time on the feed, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger post_sets_node after delete on horsegpt.post_sets for each row execute function core.sync_node_trigger();
create trigger post_set_items_node after delete on horsegpt.post_set_items for each row execute function core.sync_node_trigger();
create trigger post_set_people_node after delete on horsegpt.post_set_people for each row execute function core.sync_node_trigger();
create trigger post_extras_node after delete on horsegpt.post_extras for each row execute function core.sync_node_trigger();
create trigger post_lives_node after delete on horsegpt.post_lives for each row execute function core.sync_node_trigger();
create trigger post_people_node after delete on horsegpt.post_people for each row execute function core.sync_node_trigger();
create trigger friend_asks_node after delete on horsegpt.friend_asks for each row execute function core.sync_node_trigger();
create trigger post_notes_node after delete on horsegpt.post_notes for each row execute function core.sync_node_trigger();
create trigger post_note_votes_node after delete on horsegpt.post_note_votes for each row execute function core.sync_node_trigger();
create trigger post_boosts_node after delete on horsegpt.post_boosts for each row execute function core.sync_node_trigger();
create trigger social_links_node after delete on horsegpt.social_links for each row execute function core.sync_node_trigger();
create trigger social_days_node after delete on horsegpt.social_days for each row execute function core.sync_node_trigger();

-- Long videos, sound and documents on a post. A file opens for whoever may see the post or the comment it is on.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('post-files', 'post-files', false, 524288000,
  array['video/mp4', 'video/quicktime', 'video/webm', 'audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/webm', 'audio/ogg', 'audio/wav', 'audio/x-wav', 'application/pdf', 'text/csv', 'text/plain',
    'application/msword', 'application/vnd.ms-excel', 'application/vnd.ms-powerpoint'])
on conflict (id) do nothing;
create or replace function horsegpt.post_file_ok(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.post_extras x where (x.file_path = p_name or x.sound_path = p_name) and horsegpt.can_see_post(x.post_id))
      or exists (select 1 from horsegpt.post_comments c where c.photo = p_name and horsegpt.can_see_post(c.post_id) and horsegpt.comment_open(c));
$$;
revoke all on function horsegpt.post_file_ok(text) from public, anon, authenticated;
grant execute on function horsegpt.post_file_ok(text) to authenticated, service_role;
-- A group's folder: files on a post without a name, so their place doesn't say whose they are. Path: group/<group id>/<post id>/<file>.
alter table horsegpt.post_edits add column if not exists members_only boolean not null default false;
create or replace function horsegpt.group_file_mine(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select split_part(p_name, '/', 1) = 'group' and exists (select 1 from horsegpt.groups g where g.id::text = split_part(p_name, '/', 2) and g.allow_anonymous and horsegpt.in_group(g.id));
$$;
revoke all on function horsegpt.group_file_mine(text) from public, anon, authenticated;
grant execute on function horsegpt.group_file_mine(text) to authenticated, service_role;
create policy horsegpt_post_media_group_insert on storage.objects for insert to authenticated with check (bucket_id = 'post-media' and horsegpt.group_file_mine(name));
create policy horsegpt_post_files_select on storage.objects for select to authenticated
  using (bucket_id = 'post-files' and horsegpt.is_member() and ((storage.foldername(name))[1] = (select auth.uid())::text or horsegpt.page_file_mine(name) or horsegpt.post_file_ok(name)));
create policy horsegpt_post_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'post-files' and horsegpt.is_member() and ((storage.foldername(name))[1] = (select auth.uid())::text or horsegpt.page_file_mine(name) or horsegpt.group_file_mine(name)));
create policy horsegpt_post_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'post-files' and (storage.foldername(name))[1] = (select auth.uid())::text and horsegpt.post_file_free(name));
