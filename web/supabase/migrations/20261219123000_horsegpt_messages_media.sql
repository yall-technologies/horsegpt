-- Messages (BarnLine) change file M11 for build packages W22 and W23: richer media in every conversation (BarnLine
-- spec v2, screens M12, M22 and M23, DB change M11 media_plus).
--   1. dm-media takes round video notes (video/webm) and phone photos (image/heic). Size stays as set.
--   2. One attachment rule, now per piece (dm_attachment_ok): kinds photo, video, file, voice, video_note and sticker.
--      Extra fields a piece may carry: quality (hd or standard), preview (small copy for low-data mode), live (the
--      motion part of a live photo), alt (words describing the photo, capped in Admin), trim_start_ms / trim_end_ms
--      (where a voice or video plays from and to). Every stored path stays inside the conversation and the sender's
--      folder. A sticker points at an active sticker from the Admin-run sticker packs.
--   3. dm_set_alt: the sender adds or changes a photo's description after sending.
--   4. Albums (M23): dm_albums, dm_album_items; anyone in the chat makes an album and adds the chat's photos and videos.
--   5. Media tab (M22): dm_media(thread, kind, words, before, page) lists photos and videos, files, voice and links;
--      the words search photo descriptions, file names and message text (photo search).
--   6. Low-data and HD choices per member (member_media_prefs; Admin default when no row).
--   7. Sticker packs (sticker_packs, sticker_items) run by admins in a new private bucket "stickers"; members read.
--   Settings: messages_video_note_max_seconds 60, messages_standard_photo_px 1600, messages_preview_px 320,
--   messages_alt_text_max_chars 1000, messages_media_page 60. Switches for each piece (all on).
-- Undo: undo/UNDO_20261219123000_horsegpt_messages_media.sql.
-- Touches horsegpt, horsegpt_lockbox, the dm-media bucket row, the new stickers bucket and its storage rules. Nothing in
-- mail, fleet_ops or yalls_id.

-- 1. New types in the message bucket.
update storage.buckets
   set allowed_mime_types = array(select distinct x from unnest(coalesce(allowed_mime_types, '{}'::text[])
                                   || array['video/webm', 'image/heic']) x order by x)
 where id = 'dm-media';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('stickers', 'stickers', false, 5242880, array['image/gif', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "horsegpt_stickers_select" on storage.objects as permissive for select to authenticated
  using (bucket_id = 'stickers');
create policy "horsegpt_stickers_insert" on storage.objects as permissive for insert to authenticated
  with check (bucket_id = 'stickers' and horsegpt.is_admin());
create policy "horsegpt_stickers_delete" on storage.objects as permissive for delete to authenticated
  using (bucket_id = 'stickers' and horsegpt.is_admin());

-- Tables.
create table if not exists horsegpt_lockbox.sticker_packs (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  active boolean not null default true,
  sort integer not null default 0,
  created_by uuid,
  created_at timestamptz not null default now());
create table if not exists horsegpt_lockbox.sticker_items (
  id uuid primary key default gen_random_uuid(),
  pack_id uuid not null references horsegpt_lockbox.sticker_packs (id) on delete cascade,
  path text not null unique check (char_length(path) <= 300),
  label text not null check (char_length(btrim(label)) between 1 and 60),
  sort integer not null default 0,
  created_at timestamptz not null default now());
create table if not exists horsegpt_lockbox.dm_albums (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references horsegpt_lockbox.dm_threads (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  created_by uuid references horsegpt_lockbox.links (link_id) on delete set null,
  created_at timestamptz not null default now());
create index if not exists dm_albums_thread on horsegpt_lockbox.dm_albums (thread_id, created_at desc);
create table if not exists horsegpt_lockbox.dm_album_items (
  album_id uuid not null references horsegpt_lockbox.dm_albums (id) on delete cascade,
  message_id uuid not null references horsegpt_lockbox.dm_messages (id) on delete cascade,
  path text not null,
  added_by uuid references horsegpt_lockbox.links (link_id) on delete set null,
  added_at timestamptz not null default now(),
  primary key (album_id, path));
create table if not exists horsegpt_lockbox.member_media_prefs (
  link_id uuid primary key references horsegpt_lockbox.links (link_id) on delete cascade,
  low_data boolean not null default false,
  hd_default boolean not null default false,
  updated_at timestamptz not null default now());

alter table horsegpt_lockbox.sticker_packs enable row level security;
alter table horsegpt_lockbox.sticker_items enable row level security;
alter table horsegpt_lockbox.dm_albums enable row level security;
alter table horsegpt_lockbox.dm_album_items enable row level security;
alter table horsegpt_lockbox.member_media_prefs enable row level security;
revoke all on horsegpt_lockbox.sticker_packs, horsegpt_lockbox.sticker_items, horsegpt_lockbox.dm_albums,
              horsegpt_lockbox.dm_album_items, horsegpt_lockbox.member_media_prefs
  from public, anon, authenticated;

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, nullable, label, category, unit) values
  ('messages_video_note_max_seconds', '60'::jsonb, false, true, 'Longest round video note a member can record in Messages.',
   'integer', 5, 600, false, 'Longest video note', 'Messages', 'seconds'),
  ('messages_standard_photo_px', '1600'::jsonb, false, true, 'Longest side of a photo sent in standard quality (HD sends the original).',
   'integer', 320, 8000, false, 'Standard photo size', 'Messages', 'pixels'),
  ('messages_preview_px', '320'::jsonb, false, true, 'Longest side of the small copy shown first in low-data mode.',
   'integer', 64, 1024, false, 'Low-data preview size', 'Messages', 'pixels'),
  ('messages_alt_text_max_chars', '1000'::jsonb, false, true, 'Longest photo description. Empty: no cap.',
   'integer', 50, 10000, true, 'Photo description length', 'Messages', 'characters'),
  ('messages_media_page', '60'::jsonb, false, true, 'Photos, files or links shown per page in a chat''s media tab.',
   'integer', 12, 500, false, 'Media tab page', 'Messages', 'items')
on conflict (key) do nothing;

insert into horsegpt.feature_switches (key, enabled, members_can_read, note) values
  ('messages_hd_media_on', true, true, 'Messages: off hides the HD choice; photos go in standard size.'),
  ('messages_low_data_on', true, true, 'Messages: off hides Low-data mode in chat settings.'),
  ('messages_live_photos_on', true, true, 'Messages: off sends the still photo only when a live photo is picked.'),
  ('messages_video_notes_on', true, true, 'Messages: off hides "Video note" in the send box.'),
  ('messages_voice_trim_on', true, true, 'Messages: off hides trim before sending a voice message.'),
  ('messages_playback_speed_on', true, true, 'Messages: off hides 1x / 1.5x / 2x on voice and video.'),
  ('messages_alt_text_on', true, true, 'Messages: off hides "Describe photo".'),
  ('messages_albums_on', true, true, 'Messages: off hides albums in the media tab.'),
  ('messages_media_tab_on', true, true, 'Messages: off hides the media tab in chat info.'),
  ('messages_photo_search_on', true, true, 'Messages: off hides the search box in the media tab.'),
  ('messages_scanning_on', true, true, 'Messages: off hides "Scan" in the send box.'),
  ('messages_stickers_on', true, true, 'Messages: off hides stickers in the send box.')
on conflict (key) do nothing;

-- 2. One piece of a message.
create function horsegpt.dm_attachment_ok(p_thread uuid, p_uid uuid, p_a jsonb) returns boolean
  language plpgsql stable security definer set search_path = ''
as $$
declare v_dir text := p_thread::text || '/' || p_uid::text || '/'; v_cap int := horsegpt.setting_int('messages_alt_text_max_chars');
        v_kind text := coalesce(p_a ->> 'kind', '');
begin
  if jsonb_typeof(p_a) <> 'object' then return false; end if;
  if v_kind = 'sticker' then
    if coalesce(p_a ->> 'sticker', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
    return exists (select 1 from horsegpt_lockbox.sticker_items i join horsegpt_lockbox.sticker_packs k on k.id = i.pack_id
                   where i.id = (p_a ->> 'sticker')::uuid and i.path = p_a ->> 'path' and k.active);
  end if;
  if v_kind not in ('photo', 'video', 'file', 'voice', 'video_note') then return false; end if;
  if coalesce(p_a ->> 'path', '') not like v_dir || '%' then return false; end if;
  if p_a ? 'preview' and coalesce(p_a ->> 'preview', '') not like v_dir || '%' then return false; end if;
  if p_a ? 'live' and (v_kind <> 'photo' or coalesce(p_a ->> 'live', '') not like v_dir || '%') then return false; end if;
  if p_a ? 'quality' and coalesce(p_a ->> 'quality', '') not in ('hd', 'standard') then return false; end if;
  if p_a ? 'alt' and (jsonb_typeof(p_a -> 'alt') <> 'string' or (v_cap is not null and char_length(p_a ->> 'alt') > v_cap)) then
    return false;
  end if;
  if p_a ? 'trim_start_ms' and (jsonb_typeof(p_a -> 'trim_start_ms') <> 'number' or (p_a ->> 'trim_start_ms')::numeric < 0) then
    return false;
  end if;
  if p_a ? 'trim_end_ms' and (jsonb_typeof(p_a -> 'trim_end_ms') <> 'number'
       or (p_a ->> 'trim_end_ms')::numeric <= coalesce((p_a ->> 'trim_start_ms')::numeric, 0)) then
    return false;
  end if;
  return true;
end $$;
alter function horsegpt.dm_attachment_ok(uuid, uuid, jsonb) owner to postgres;
revoke all on function horsegpt.dm_attachment_ok(uuid, uuid, jsonb) from public, anon;
grant execute on function horsegpt.dm_attachment_ok(uuid, uuid, jsonb) to authenticated, service_role;

CREATE OR REPLACE FUNCTION horsegpt.dm_attachments_ok(p_thread uuid, p_uid uuid, p_attachments jsonb) returns boolean
  language sql stable set search_path = ''
as $$
  select jsonb_typeof(coalesce(p_attachments, '[]'::jsonb)) = 'array'
     and not exists (select 1 from jsonb_array_elements(coalesce(p_attachments, '[]'::jsonb)) a
                     where not horsegpt.dm_attachment_ok(p_thread, p_uid, a));
$$;

-- 3. Describe a photo after sending (sender only; empty removes it).
create function horsegpt.dm_set_alt(p_message uuid, p_path text, p_alt text) returns void
  language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link(); v_alt text := nullif(btrim(coalesce(p_alt, '')), '');
        v_cap int := horsegpt.setting_int('messages_alt_text_max_chars');
begin
  if v_cap is not null and char_length(coalesce(v_alt, '')) > v_cap then
    raise exception 'HG_TOO_LONG: up to % characters', v_cap using errcode = '22023';
  end if;
  update horsegpt_lockbox.dm_messages d
     set attachments = (select jsonb_agg(case when e ->> 'path' = p_path
                                              then case when v_alt is null then e - 'alt' else e || jsonb_build_object('alt', v_alt) end
                                              else e end order by n)
                          from jsonb_array_elements(d.attachments) with ordinality x(e, n))
   where d.id = p_message and d.sender_link = v_me and d.hidden_at is null
     and exists (select 1 from jsonb_array_elements(d.attachments) e where e ->> 'path' = p_path and e ->> 'kind' in ('photo', 'video'));
  if not found then raise exception 'Photo not found' using errcode = '42501'; end if;
end $$;
alter function horsegpt.dm_set_alt(uuid, text, text) owner to postgres;
revoke all on function horsegpt.dm_set_alt(uuid, text, text) from public, anon;
grant execute on function horsegpt.dm_set_alt(uuid, text, text) to authenticated, service_role;

-- One message's pieces, for "Describe photo" and "Add to album" (anyone who can read the message).
create function horsegpt.dm_message_pieces(p_message uuid) returns table (thread_id uuid, mine boolean, pieces jsonb)
  language sql stable security definer set search_path = ''
as $$
  select d.thread_id, d.sender_link = horsegpt_lockbox.my_link(), d.attachments
    from horsegpt_lockbox.dm_messages d
   where d.id = p_message and horsegpt.dm_message_ok(p_message) is not null and d.hidden_at is null;
$$;
alter function horsegpt.dm_message_pieces(uuid) owner to postgres;
revoke all on function horsegpt.dm_message_pieces(uuid) from public, anon;
grant execute on function horsegpt.dm_message_pieces(uuid) to authenticated, service_role;

-- 5. Media tab: one row per photo, video, file, voice or link, newest first. Words search descriptions, names and text.
create function horsegpt.dm_media(p_thread uuid, p_kind text, p_q text default null, p_before timestamptz default null)
  returns table (message_id uuid, created_at timestamptz, mine boolean, sender_name text, piece jsonb)
  language plpgsql stable security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link(); v_q text := nullif(btrim(coalesce(p_q, '')), '');
        v_page int := coalesce(horsegpt.setting_int('messages_media_page'), 60);
begin
  if v_me is null or not horsegpt.dm_thread_access(p_thread) then raise exception 'Thread not found' using errcode = '42501'; end if;
  if p_kind not in ('media', 'files', 'voice', 'links') then raise exception 'HG_BAD_KIND' using errcode = '22023'; end if;
  return query
  with rows as (
    select d.id, d.created_at, d.sender_link, d.body, e.piece
      from horsegpt_lockbox.dm_messages d
      cross join lateral (
        select a as piece from jsonb_array_elements(d.attachments) a where p_kind <> 'links'
        union all
        select jsonb_build_object('kind', 'link', 'url', m[1]) from regexp_matches(coalesce(d.body, ''), '(https?://[^\s<>"]+)', 'g') m
         where p_kind = 'links') e
     where d.thread_id = p_thread and d.hidden_at is null
       and (p_before is null or d.created_at < p_before)
       and (d.sender_link = v_me or not horsegpt.blocked_either(horsegpt.user_of_link(d.sender_link))))
  select r.id, r.created_at, r.sender_link = v_me, horsegpt.safe_name(horsegpt.user_of_link(r.sender_link)), r.piece
    from rows r
   where case p_kind when 'media' then r.piece ->> 'kind' in ('photo', 'video', 'video_note')
                     when 'files' then r.piece ->> 'kind' = 'file'
                     when 'voice' then r.piece ->> 'kind' = 'voice'
                     else true end
     and (v_q is null or coalesce(r.piece ->> 'alt', '') ilike '%' || v_q || '%' or coalesce(r.piece ->> 'name', '') ilike '%' || v_q || '%'
          or coalesce(r.piece ->> 'url', '') ilike '%' || v_q || '%' or coalesce(r.body, '') ilike '%' || v_q || '%')
   order by r.created_at desc
   limit v_page;
end $$;
alter function horsegpt.dm_media(uuid, text, text, timestamptz) owner to postgres;
revoke all on function horsegpt.dm_media(uuid, text, text, timestamptz) from public, anon;
grant execute on function horsegpt.dm_media(uuid, text, text, timestamptz) to authenticated, service_role;

-- 4. Albums.
create function horsegpt.dm_album_create(p_thread uuid, p_name text) returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link(); v_id uuid;
begin
  if v_me is null or not horsegpt.dm_thread_access(p_thread) then raise exception 'Thread not found' using errcode = '42501'; end if;
  insert into horsegpt_lockbox.dm_albums (thread_id, name, created_by) values (p_thread, btrim(coalesce(p_name, '')), v_me)
  returning id into v_id;
  return v_id;
end $$;
alter function horsegpt.dm_album_create(uuid, text) owner to postgres;
revoke all on function horsegpt.dm_album_create(uuid, text) from public, anon;
grant execute on function horsegpt.dm_album_create(uuid, text) to authenticated, service_role;

create function horsegpt.dm_album_add(p_album uuid, p_message uuid, p_path text) returns void
  language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link(); v_thread uuid;
begin
  select a.thread_id into v_thread from horsegpt_lockbox.dm_albums a where a.id = p_album;
  if v_me is null or v_thread is null or not horsegpt.dm_thread_access(v_thread)
     or horsegpt.dm_message_ok(p_message) is distinct from v_thread then
    raise exception 'Album not found' using errcode = '42501';
  end if;
  if not exists (select 1 from horsegpt_lockbox.dm_messages d, jsonb_array_elements(d.attachments) e
                 where d.id = p_message and e ->> 'path' = p_path and e ->> 'kind' in ('photo', 'video', 'video_note')) then
    raise exception 'HG_NOT_MEDIA: only photos and videos go in an album' using errcode = '22023';
  end if;
  insert into horsegpt_lockbox.dm_album_items (album_id, message_id, path, added_by) values (p_album, p_message, p_path, v_me)
  on conflict (album_id, path) do nothing;
end $$;
alter function horsegpt.dm_album_add(uuid, uuid, text) owner to postgres;
revoke all on function horsegpt.dm_album_add(uuid, uuid, text) from public, anon;
grant execute on function horsegpt.dm_album_add(uuid, uuid, text) to authenticated, service_role;

-- Whoever added a piece, or made the album, can take it out.
create function horsegpt.dm_album_remove(p_album uuid, p_path text) returns void
  language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link();
begin
  delete from horsegpt_lockbox.dm_album_items i using horsegpt_lockbox.dm_albums a
   where i.album_id = p_album and i.path = p_path and a.id = i.album_id and horsegpt.dm_thread_access(a.thread_id)
     and (i.added_by = v_me or a.created_by = v_me);
  if not found then raise exception 'Not found' using errcode = '42501'; end if;
end $$;
alter function horsegpt.dm_album_remove(uuid, text) owner to postgres;
revoke all on function horsegpt.dm_album_remove(uuid, text) from public, anon;
grant execute on function horsegpt.dm_album_remove(uuid, text) to authenticated, service_role;

create function horsegpt.dm_albums_for(p_thread uuid)
  returns table (id uuid, name text, items integer, cover text, mine boolean, created_at timestamptz)
  language plpgsql stable security definer set search_path = ''
as $$
begin
  if not horsegpt.dm_thread_access(p_thread) then raise exception 'Thread not found' using errcode = '42501'; end if;
  return query
  select a.id, a.name, (select count(*)::int from horsegpt_lockbox.dm_album_items i where i.album_id = a.id),
         (select i.path from horsegpt_lockbox.dm_album_items i where i.album_id = a.id order by i.added_at limit 1),
         a.created_by = horsegpt_lockbox.my_link(), a.created_at
    from horsegpt_lockbox.dm_albums a where a.thread_id = p_thread order by a.created_at desc;
end $$;
alter function horsegpt.dm_albums_for(uuid) owner to postgres;
revoke all on function horsegpt.dm_albums_for(uuid) from public, anon;
grant execute on function horsegpt.dm_albums_for(uuid) to authenticated, service_role;

create function horsegpt.dm_album_items_list(p_album uuid)
  returns table (message_id uuid, path text, piece jsonb, mine boolean, added_at timestamptz)
  language plpgsql stable security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link(); v_thread uuid;
begin
  select a.thread_id into v_thread from horsegpt_lockbox.dm_albums a where a.id = p_album;
  if v_thread is null or not horsegpt.dm_thread_access(v_thread) then raise exception 'Album not found' using errcode = '42501'; end if;
  return query
  select i.message_id, i.path, (select e from jsonb_array_elements(d.attachments) e where e ->> 'path' = i.path limit 1),
         i.added_by = v_me, i.added_at
    from horsegpt_lockbox.dm_album_items i join horsegpt_lockbox.dm_messages d on d.id = i.message_id
   where i.album_id = p_album and d.hidden_at is null
     and (d.sender_link = v_me or not horsegpt.blocked_either(horsegpt.user_of_link(d.sender_link)))
   order by i.added_at;
end $$;
alter function horsegpt.dm_album_items_list(uuid) owner to postgres;
revoke all on function horsegpt.dm_album_items_list(uuid) from public, anon;
grant execute on function horsegpt.dm_album_items_list(uuid) to authenticated, service_role;

-- 6. Low-data and HD choices.
create function horsegpt.dm_media_prefs() returns table (low_data boolean, hd_default boolean)
  language sql stable security definer set search_path = ''
as $$
  select coalesce(p.low_data, false), coalesce(p.hd_default, false)
    from (select 1) x left join horsegpt_lockbox.member_media_prefs p on p.link_id = horsegpt_lockbox.my_link();
$$;
alter function horsegpt.dm_media_prefs() owner to postgres;
revoke all on function horsegpt.dm_media_prefs() from public, anon;
grant execute on function horsegpt.dm_media_prefs() to authenticated, service_role;

create function horsegpt.dm_media_prefs_set(p_low_data boolean, p_hd_default boolean) returns void
  language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link();
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  insert into horsegpt_lockbox.member_media_prefs (link_id, low_data, hd_default)
  values (v_me, coalesce(p_low_data, false), coalesce(p_hd_default, false))
  on conflict (link_id) do update set low_data = excluded.low_data, hd_default = excluded.hd_default, updated_at = now();
end $$;
alter function horsegpt.dm_media_prefs_set(boolean, boolean) owner to postgres;
revoke all on function horsegpt.dm_media_prefs_set(boolean, boolean) from public, anon;
grant execute on function horsegpt.dm_media_prefs_set(boolean, boolean) to authenticated, service_role;

-- 7. Stickers: members see active packs; admins see all and edit (logged).
create function horsegpt.sticker_packs_list()
  returns table (id uuid, name text, active boolean, items jsonb)
  language sql stable security definer set search_path = ''
as $$
  select k.id, k.name, k.active,
         coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'path', i.path, 'label', i.label) order by i.sort, i.created_at)
                     from horsegpt_lockbox.sticker_items i where i.pack_id = k.id), '[]'::jsonb)
    from horsegpt_lockbox.sticker_packs k
   where (select auth.uid()) is not null and (k.active or horsegpt.is_admin())
   order by k.sort, k.created_at;
$$;
alter function horsegpt.sticker_packs_list() owner to postgres;
revoke all on function horsegpt.sticker_packs_list() from public, anon;
grant execute on function horsegpt.sticker_packs_list() to authenticated, service_role;

create function horsegpt.sticker_pack_save(p_id uuid, p_name text, p_active boolean) returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare v_id uuid := p_id;
begin
  if not horsegpt.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  if v_id is null then
    insert into horsegpt_lockbox.sticker_packs (name, active, created_by) values (btrim(coalesce(p_name, '')), coalesce(p_active, true), (select auth.uid()))
    returning id into v_id;
  else
    update horsegpt_lockbox.sticker_packs set name = btrim(coalesce(p_name, name)), active = coalesce(p_active, active) where id = v_id;
    if not found then raise exception 'Pack not found' using errcode = '22023'; end if;
  end if;
  insert into horsegpt.audit_log (actor, action, target_kind, target_id, after)
  values ((select auth.uid()), 'messages.sticker_pack', 'sticker_pack', v_id::text, jsonb_build_object('name', p_name, 'active', p_active));
  return v_id;
end $$;
alter function horsegpt.sticker_pack_save(uuid, text, boolean) owner to postgres;
revoke all on function horsegpt.sticker_pack_save(uuid, text, boolean) from public, anon;
grant execute on function horsegpt.sticker_pack_save(uuid, text, boolean) to authenticated, service_role;

-- The image is uploaded first to stickers/<pack>/...; the row points at it.
create function horsegpt.sticker_item_add(p_pack uuid, p_path text, p_label text) returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare v_id uuid;
begin
  if not horsegpt.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  if coalesce(p_path, '') not like p_pack::text || '/%' then raise exception 'HG_BAD_PATH' using errcode = '22023'; end if;
  insert into horsegpt_lockbox.sticker_items (pack_id, path, label, sort)
  values (p_pack, p_path, btrim(coalesce(p_label, '')),
          coalesce((select max(i.sort) + 1 from horsegpt_lockbox.sticker_items i where i.pack_id = p_pack), 0))
  returning id into v_id;
  insert into horsegpt.audit_log (actor, action, target_kind, target_id, after)
  values ((select auth.uid()), 'messages.sticker_add', 'sticker_pack', p_pack::text, jsonb_build_object('item', v_id, 'label', p_label));
  return v_id;
end $$;
alter function horsegpt.sticker_item_add(uuid, text, text) owner to postgres;
revoke all on function horsegpt.sticker_item_add(uuid, text, text) from public, anon;
grant execute on function horsegpt.sticker_item_add(uuid, text, text) to authenticated, service_role;

-- Removing a sticker keeps messages that used it; they show "Sticker no longer available".
create function horsegpt.sticker_item_remove(p_item uuid) returns void
  language plpgsql security definer set search_path = ''
as $$
declare v_pack uuid;
begin
  if not horsegpt.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  delete from horsegpt_lockbox.sticker_items where id = p_item returning pack_id into v_pack;
  if v_pack is null then raise exception 'Sticker not found' using errcode = '22023'; end if;
  insert into horsegpt.audit_log (actor, action, target_kind, target_id, after)
  values ((select auth.uid()), 'messages.sticker_remove', 'sticker_pack', v_pack::text, jsonb_build_object('item', p_item));
end $$;
alter function horsegpt.sticker_item_remove(uuid) owner to postgres;
revoke all on function horsegpt.sticker_item_remove(uuid) from public, anon;
grant execute on function horsegpt.sticker_item_remove(uuid) to authenticated, service_role;
