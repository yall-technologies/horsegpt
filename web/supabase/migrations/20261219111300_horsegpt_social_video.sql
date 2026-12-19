-- Corral W27-W29 (Phase 3 Track A), S14 / C27 / C28: videos, the Videos tab, the editor and remix.
--   A video is a file in the owner's own folder plus its edit: trim, speed, overlay text, captions (WebVTT), a sound
--   from the Admin's sound list, chapters, a series, and remix_of (a video made from another). Edits are applied at
--   playback, so the original file is never changed. Watch events (seconds watched, finished) feed the Videos tab
--   order, weighted by Admin settings. Everything starts at the Admin's default audience (Public).
-- Additive only. Undo: supabase/undo/UNDO_20261219111300_*.sql.

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, label, category, unit) values
  ('social_video_max_minutes', '90'::jsonb, false, false, 'Longest video a member can post.', 'integer', 1, 600, 'Videos: longest', 'Social', 'minutes'),
  ('social_short_max_seconds', '180'::jsonb, false, false, 'Videos up to this long count as shorts.', 'integer', 15, 1200, 'Videos: short up to', 'Social', 'seconds'),
  ('social_rank_watch_time', '30'::jsonb, false, false, 'Videos tab weight for average seconds watched.', 'integer', 0, 100, 'Videos rank: watch time', 'Social', 'weight'),
  ('social_rank_finish_rate', '30'::jsonb, false, false, 'Videos tab weight for how often people finish it.', 'integer', 0, 100, 'Videos rank: finish rate', 'Social', 'weight'),
  ('social_rank_sends', '20'::jsonb, false, false, 'Videos tab weight for remixes made from it.', 'integer', 0, 100, 'Videos rank: remixes and sends', 'Social', 'weight'),
  ('social_rank_saves', '20'::jsonb, false, false, 'Videos tab weight for how new it is.', 'integer', 0, 100, 'Videos rank: freshness', 'Social', 'weight')
on conflict (key) do nothing;
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('social_videos_tab', true, false, 'Videos tab. Off: tab hidden; videos stay on member pages.'),
  ('social_editor', true, false, 'Video editor (trim, speed, text, captions, sound). Off: plain upload only.'),
  ('social_remix', true, false, 'Remix a video. Off: Remix hidden everywhere.')
on conflict (key) do nothing;

create table horsegpt.audio_tracks (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  artist text check (char_length(artist) <= 120),
  audio_url text not null check (char_length(audio_url) <= 2048 and audio_url ~ '^https://[^ ]+$'),
  added_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create table horsegpt.video_series (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  created_at timestamptz not null default now()
);
create table horsegpt.videos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  media_path text not null check (char_length(media_path) between 3 and 400),
  title text check (char_length(title) <= 160),
  duration_seconds integer not null check (duration_seconds between 1 and 36000),
  orientation text not null default 'portrait' check (orientation in ('portrait', 'landscape', 'square')),
  trim_start numeric(8,2) not null default 0 check (trim_start >= 0),
  trim_end numeric(8,2) check (trim_end is null or trim_end > trim_start),
  speed numeric(3,2) not null default 1 check (speed between 0.25 and 4),
  overlay_text text check (char_length(overlay_text) <= 200),
  captions_vtt text check (char_length(captions_vtt) <= 20000 and (captions_vtt is null or captions_vtt like 'WEBVTT%')),
  audio_track_id uuid references horsegpt.audio_tracks (id) on delete set null,
  remix_of uuid references horsegpt.videos (id) on delete set null,
  series_id uuid references horsegpt.video_series (id) on delete set null,
  series_position integer check (series_position is null or series_position >= 1),
  audience text not null default horsegpt.social_item_audience_default() check (audience in ('public', 'members', 'followers')),
  created_at timestamptz not null default now(),
  hidden_at timestamptz,
  constraint videos_media_own_folder check (split_part(media_path, '/', 1) = owner_id::text)
);
create index videos_created on horsegpt.videos (created_at desc);
create index videos_owner on horsegpt.videos (owner_id, created_at desc);
create index videos_remix on horsegpt.videos (remix_of);
create table horsegpt.video_chapters (
  video_id uuid not null references horsegpt.videos (id) on delete cascade,
  at_seconds integer not null check (at_seconds >= 0),
  title text not null check (char_length(btrim(title)) between 1 and 80),
  primary key (video_id, at_seconds)
);
create table horsegpt.watch_events (
  id bigint generated always as identity primary key,
  video_id uuid not null references horsegpt.videos (id) on delete cascade,
  viewer uuid not null default auth.uid() references auth.users (id) on delete cascade,
  watched_seconds integer not null check (watched_seconds between 0 and 36000),
  finished boolean not null default false,
  at timestamptz not null default now()
);
create index watch_events_video on horsegpt.watch_events (video_id, at desc);

-- Each video's limit check: no longer than the Admin's longest-video setting.
create function horsegpt.video_length_ok() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if new.duration_seconds > 60 * horsegpt.social_setting_int('social_video_max_minutes') then
    raise exception 'HG_TOO_LONG: videos can be up to % minutes', horsegpt.social_setting_int('social_video_max_minutes') using errcode = '22023';
  end if;
  if new.remix_of is not null and not horsegpt.social_switch_on('social_remix') then
    raise exception 'HG_OFF: remix is switched off' using errcode = '22023';
  end if;
  return new;
end $$;
alter function horsegpt.video_length_ok() owner to postgres;
create trigger videos_length_ok before insert or update of duration_seconds, remix_of on horsegpt.videos
  for each row execute function horsegpt.video_length_ok();

create function horsegpt.video_visible(p_video uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.videos v where v.id = p_video
    and (v.owner_id = (select auth.uid()) or (v.hidden_at is null and horsegpt.social_item_visible(v.owner_id, v.audience))));
$$;
alter function horsegpt.video_visible(uuid) owner to postgres;
grant execute on function horsegpt.video_visible(uuid) to authenticated;

alter table horsegpt.audio_tracks owner to postgres;
alter table horsegpt.video_series owner to postgres;
alter table horsegpt.videos owner to postgres;
alter table horsegpt.video_chapters owner to postgres;
alter table horsegpt.watch_events owner to postgres;
alter table horsegpt.audio_tracks enable row level security;
alter table horsegpt.video_series enable row level security;
alter table horsegpt.videos enable row level security;
alter table horsegpt.video_chapters enable row level security;
alter table horsegpt.watch_events enable row level security;
alter table horsegpt.audio_tracks force row level security;
alter table horsegpt.video_series force row level security;
alter table horsegpt.videos force row level security;
alter table horsegpt.video_chapters force row level security;
alter table horsegpt.watch_events force row level security;
revoke all on horsegpt.audio_tracks, horsegpt.video_series, horsegpt.videos, horsegpt.video_chapters, horsegpt.watch_events from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.audio_tracks, horsegpt.video_series, horsegpt.videos, horsegpt.video_chapters to authenticated;
grant insert on horsegpt.watch_events to authenticated;
grant all on horsegpt.audio_tracks, horsegpt.video_series, horsegpt.videos, horsegpt.video_chapters, horsegpt.watch_events to service_role;

create policy audio_tracks_read on horsegpt.audio_tracks for select to authenticated using (horsegpt.is_member());
create policy audio_tracks_admin on horsegpt.audio_tracks for all to authenticated using (horsegpt.is_admin()) with check (horsegpt.is_admin());
create policy video_series_read on horsegpt.video_series for select to authenticated using (horsegpt.is_member());
create policy video_series_write on horsegpt.video_series for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()) and horsegpt.is_member());
create policy videos_read on horsegpt.videos for select to authenticated using (horsegpt.video_visible(id));
create policy videos_write on horsegpt.videos for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()) and horsegpt.is_member());
create policy video_chapters_read on horsegpt.video_chapters for select to authenticated using (horsegpt.video_visible(video_id));
create policy video_chapters_write on horsegpt.video_chapters for all to authenticated
  using (exists (select 1 from horsegpt.videos v where v.id = video_id and v.owner_id = (select auth.uid())))
  with check (exists (select 1 from horsegpt.videos v where v.id = video_id and v.owner_id = (select auth.uid())));
create policy watch_events_add on horsegpt.watch_events for insert to authenticated
  with check (viewer = (select auth.uid()) and horsegpt.video_visible(video_id));

-- Videos tab: what I can see, ordered by the Admin's weights (watch time, finish rate, remixes, freshness).
create function horsegpt.videos_feed(p_kind text default null, p_limit integer default 30)
  returns table (id uuid, owner_id uuid, owner_name text, title text, media_path text, duration_seconds integer, orientation text,
                 remixes integer, avg_watch numeric, finish_rate numeric, score numeric, created_at timestamptz)
  language sql stable security definer set search_path = '' as $$
  with w as (select horsegpt.social_setting_int('social_rank_watch_time') wt, horsegpt.social_setting_int('social_rank_finish_rate') fr,
                    horsegpt.social_setting_int('social_rank_sends') rs, horsegpt.social_setting_int('social_rank_saves') nw,
                    horsegpt.social_setting_int('social_short_max_seconds') short),
       s as (select v.*, (select count(*)::int from horsegpt.videos r where r.remix_of = v.id and r.hidden_at is null) rx,
                    (select coalesce(avg(e.watched_seconds), 0) from horsegpt.watch_events e where e.video_id = v.id) aw,
                    (select coalesce(avg(e.finished::int), 0) from horsegpt.watch_events e where e.video_id = v.id) fin
             from horsegpt.videos v, w
             where horsegpt.is_member() and horsegpt.social_switch_on('social_videos_tab') and v.hidden_at is null
               and horsegpt.social_item_visible(v.owner_id, v.audience)
               and (p_kind is null or (p_kind = 'short' and v.duration_seconds <= w.short) or (p_kind = 'long' and v.duration_seconds > w.short)))
  select s.id, s.owner_id, horsegpt.display_name(s.owner_id), s.title, s.media_path, s.duration_seconds, s.orientation, s.rx,
         round(s.aw, 1), round(s.fin, 3),
         round(w.wt * least(s.aw / greatest(s.duration_seconds, 1), 1) + w.fr * s.fin + w.rs * least(s.rx, 10) / 10.0
               + w.nw * greatest(0, 1 - extract(epoch from now() - s.created_at) / 604800.0), 3),
         s.created_at
  from s, w
  order by 11 desc, s.created_at desc
  limit greatest(1, least(coalesce(p_limit, 30), 100));
$$;
alter function horsegpt.videos_feed(text, integer) owner to postgres;
revoke all on function horsegpt.videos_feed(text, integer) from public, anon;
grant execute on function horsegpt.videos_feed(text, integer) to authenticated;

-- Owner's numbers for one video.
create function horsegpt.video_stats(p_video uuid)
  returns table (views integer, viewers integer, avg_watch numeric, finish_rate numeric, remixes integer)
  language sql stable security definer set search_path = '' as $$
  select count(e.*)::int, count(distinct e.viewer)::int, round(coalesce(avg(e.watched_seconds), 0), 1), round(coalesce(avg(e.finished::int), 0), 3),
         (select count(*)::int from horsegpt.videos r where r.remix_of = p_video)
  from horsegpt.videos v left join horsegpt.watch_events e on e.video_id = v.id
  where v.id = p_video and (v.owner_id = (select auth.uid()) or horsegpt.is_admin())
  group by v.id;
$$;
alter function horsegpt.video_stats(uuid) owner to postgres;
revoke all on function horsegpt.video_stats(uuid) from public, anon;
grant execute on function horsegpt.video_stats(uuid) to authenticated;
