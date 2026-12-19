-- Corral W26 (Phase 3 Track A), S13 / C25 / C26: Stories and highlights.
--   A story is a photo or video with an optional caption that shows for the Admin's story hours (setting
--   social_story_hours), then leaves the tray but stays for its owner and in any highlight. Stickers: poll,
--   question, link, mention, horse. Viewers are counted (owner sees who). Everything starts at the Admin's default
--   audience (Public). Admin switch social_stories hides the tray and stops new stories; highlights stay.
-- Additive only. Undo: supabase/undo/UNDO_20261219111200_*.sql.

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, label, category, unit) values
  ('social_story_hours', '24'::jsonb, false, false, 'How long a story shows in the tray.', 'integer', 1, 168, 'Stories: hours shown', 'Social', 'hours'),
  ('social_story_edit_minutes', '15'::jsonb, false, false, 'How long after posting a story caption can be edited.', 'integer', 0, 1440, 'Stories: edit window', 'Social', 'minutes')
on conflict (key) do nothing;
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('social_stories', true, false, 'Stories tray and story maker. Off: tray hidden and no new stories; highlights stay.')
on conflict (key) do nothing;

create function horsegpt.social_story_expiry() returns timestamptz
  language sql stable security definer set search_path = '' as $$
  select now() + make_interval(hours => horsegpt.social_setting_int('social_story_hours'));
$$;
alter function horsegpt.social_story_expiry() owner to postgres;

create table horsegpt.stories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  media_path text not null check (char_length(media_path) between 3 and 400),
  constraint stories_media_own_folder check (split_part(media_path, '/', 1) = owner_id::text),
  media_kind text not null default 'photo' check (media_kind in ('photo', 'video')),
  caption text check (char_length(caption) <= 500),
  audience text not null default horsegpt.social_item_audience_default() check (audience in ('public', 'members', 'followers')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default horsegpt.social_story_expiry(),
  hidden_at timestamptz
);
create index stories_owner_created on horsegpt.stories (owner_id, created_at desc);
create index stories_expires on horsegpt.stories (expires_at);

create table horsegpt.highlights (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 40),
  audience text not null default horsegpt.social_item_audience_default() check (audience in ('public', 'members', 'followers')),
  created_at timestamptz not null default now()
);
create table horsegpt.highlight_items (
  highlight_id uuid not null references horsegpt.highlights (id) on delete cascade,
  story_id uuid not null references horsegpt.stories (id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (highlight_id, story_id)
);
create table horsegpt.story_views (
  story_id uuid not null references horsegpt.stories (id) on delete cascade,
  viewer uuid not null default auth.uid() references auth.users (id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (story_id, viewer)
);
create table horsegpt.story_stickers (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references horsegpt.stories (id) on delete cascade,
  kind text not null check (kind in ('poll', 'question', 'link', 'mention', 'horse')),
  payload jsonb not null default '{}'::jsonb check (pg_column_size(payload) <= 4000)
);
create table horsegpt.story_answers (
  sticker_id uuid not null references horsegpt.story_stickers (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  answer jsonb not null check (pg_column_size(answer) <= 2000),
  answered_at timestamptz not null default now(),
  primary key (sticker_id, user_id)
);

-- Can the caller see this story? Live in the tray, or kept in a highlight; the owner always can.
create function horsegpt.story_visible(p_story uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from horsegpt.stories s
    where s.id = p_story
      and (s.owner_id = (select auth.uid())
           or (s.hidden_at is null and horsegpt.social_item_visible(s.owner_id, s.audience)
               and (s.expires_at > now() or exists (select 1 from horsegpt.highlight_items h where h.story_id = s.id)))));
$$;
alter function horsegpt.story_visible(uuid) owner to postgres;
grant execute on function horsegpt.story_visible(uuid) to authenticated;

create function horsegpt.story_owner(p_story uuid) returns uuid
  language sql stable security definer set search_path = '' as $$
  select s.owner_id from horsegpt.stories s where s.id = p_story;
$$;
alter function horsegpt.story_owner(uuid) owner to postgres;
grant execute on function horsegpt.story_owner(uuid) to authenticated;

alter table horsegpt.stories owner to postgres;
alter table horsegpt.highlights owner to postgres;
alter table horsegpt.highlight_items owner to postgres;
alter table horsegpt.story_views owner to postgres;
alter table horsegpt.story_stickers owner to postgres;
alter table horsegpt.story_answers owner to postgres;
alter table horsegpt.stories enable row level security;
alter table horsegpt.highlights enable row level security;
alter table horsegpt.highlight_items enable row level security;
alter table horsegpt.story_views enable row level security;
alter table horsegpt.story_stickers enable row level security;
alter table horsegpt.story_answers enable row level security;
alter table horsegpt.stories force row level security;
alter table horsegpt.highlights force row level security;
alter table horsegpt.highlight_items force row level security;
alter table horsegpt.story_views force row level security;
alter table horsegpt.story_stickers force row level security;
alter table horsegpt.story_answers force row level security;
revoke all on horsegpt.stories, horsegpt.highlights, horsegpt.highlight_items, horsegpt.story_views, horsegpt.story_stickers, horsegpt.story_answers from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.stories, horsegpt.highlights, horsegpt.highlight_items, horsegpt.story_stickers to authenticated;
grant select, insert on horsegpt.story_views to authenticated;
grant select, insert, update on horsegpt.story_answers to authenticated;
grant all on horsegpt.stories, horsegpt.highlights, horsegpt.highlight_items, horsegpt.story_views, horsegpt.story_stickers, horsegpt.story_answers to service_role;

create policy stories_read on horsegpt.stories for select to authenticated using (horsegpt.story_visible(id));
create policy stories_write on horsegpt.stories for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()) and horsegpt.is_member() and horsegpt.social_switch_on('social_stories'));
create policy highlights_read on horsegpt.highlights for select to authenticated using (horsegpt.social_item_visible(owner_id, audience));
create policy highlights_write on horsegpt.highlights for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()) and horsegpt.is_member());
create policy highlight_items_read on horsegpt.highlight_items for select to authenticated using (horsegpt.story_visible(story_id));
create policy highlight_items_write on horsegpt.highlight_items for all to authenticated
  using (exists (select 1 from horsegpt.highlights h where h.id = highlight_id and h.owner_id = (select auth.uid())))
  with check (exists (select 1 from horsegpt.highlights h where h.id = highlight_id and h.owner_id = (select auth.uid()))
              and horsegpt.story_owner(story_id) = (select auth.uid()));
create policy story_views_read on horsegpt.story_views for select to authenticated
  using (viewer = (select auth.uid()) or horsegpt.story_owner(story_id) = (select auth.uid()));
create policy story_views_add on horsegpt.story_views for insert to authenticated
  with check (viewer = (select auth.uid()) and horsegpt.story_visible(story_id));
create policy story_stickers_read on horsegpt.story_stickers for select to authenticated using (horsegpt.story_visible(story_id));
create policy story_stickers_write on horsegpt.story_stickers for all to authenticated
  using (horsegpt.story_owner(story_id) = (select auth.uid())) with check (horsegpt.story_owner(story_id) = (select auth.uid()));
create policy story_answers_read on horsegpt.story_answers for select to authenticated
  using (user_id = (select auth.uid())
         or exists (select 1 from horsegpt.story_stickers k where k.id = sticker_id and horsegpt.story_owner(k.story_id) = (select auth.uid())));
create policy story_answers_write on horsegpt.story_answers for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and exists (select 1 from horsegpt.story_stickers k where k.id = sticker_id and horsegpt.story_visible(k.story_id)));

-- The tray: people with stories I can see right now, the ones I haven't fully seen first.
create function horsegpt.stories_tray(p_limit integer default 50)
  returns table (owner_id uuid, name text, latest timestamptz, stories integer, unseen integer)
  language sql stable security definer set search_path = '' as $$
  select s.owner_id, horsegpt.display_name(s.owner_id), max(s.created_at), count(*)::int,
         count(*) filter (where not exists (select 1 from horsegpt.story_views v where v.story_id = s.id and v.viewer = (select auth.uid())))::int
  from horsegpt.stories s
  where horsegpt.is_member() and horsegpt.social_switch_on('social_stories') and s.expires_at > now() and s.hidden_at is null
    and horsegpt.social_item_visible(s.owner_id, s.audience)
  group by s.owner_id
  order by (s.owner_id = (select auth.uid())) desc, (count(*) filter (where not exists (select 1 from horsegpt.story_views v where v.story_id = s.id and v.viewer = (select auth.uid()))) > 0) desc, max(s.created_at) desc
  limit greatest(1, least(coalesce(p_limit, 50), 200));
$$;
alter function horsegpt.stories_tray(integer) owner to postgres;
revoke all on function horsegpt.stories_tray(integer) from public, anon;
grant execute on function horsegpt.stories_tray(integer) to authenticated;
