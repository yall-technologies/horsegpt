-- Undo for 20261219123000_horsegpt_messages_media.sql (Messages M11 / W22-W23). Removes the new functions, storage rules,
-- switches and settings rows, puts the attachment rule back to its M7 body (photo, video, file, voice) and takes the new
-- types off the message bucket. The album, sticker and media-choice tables and the stickers bucket stay (unused);
-- files already stored stay.
drop function if exists horsegpt.sticker_item_remove(uuid);
drop function if exists horsegpt.sticker_item_add(uuid, text, text);
drop function if exists horsegpt.sticker_pack_save(uuid, text, boolean);
drop function if exists horsegpt.sticker_packs_list();
drop function if exists horsegpt.dm_media_prefs_set(boolean, boolean);
drop function if exists horsegpt.dm_media_prefs();
drop function if exists horsegpt.dm_album_items_list(uuid);
drop function if exists horsegpt.dm_albums_for(uuid);
drop function if exists horsegpt.dm_album_remove(uuid, text);
drop function if exists horsegpt.dm_album_add(uuid, uuid, text);
drop function if exists horsegpt.dm_album_create(uuid, text);
drop function if exists horsegpt.dm_media(uuid, text, text, timestamptz);
drop function if exists horsegpt.dm_message_pieces(uuid);
drop function if exists horsegpt.dm_set_alt(uuid, text, text);

create or replace function horsegpt.dm_attachments_ok(p_thread uuid, p_uid uuid, p_attachments jsonb) returns boolean
  language sql immutable set search_path = ''
as $$
  select not exists (select 1 from jsonb_array_elements(coalesce(p_attachments, '[]'::jsonb)) a
                     where coalesce(a ->> 'path', '') not like p_thread::text || '/' || p_uid::text || '/%'
                        or coalesce(a ->> 'kind', '') not in ('photo', 'video', 'file', 'voice'));
$$;
drop function if exists horsegpt.dm_attachment_ok(uuid, uuid, jsonb);

drop policy if exists "horsegpt_stickers_delete" on storage.objects;
drop policy if exists "horsegpt_stickers_insert" on storage.objects;
drop policy if exists "horsegpt_stickers_select" on storage.objects;

update storage.buckets
   set allowed_mime_types = array(select x from unnest(allowed_mime_types) x where x not in ('video/webm', 'image/heic') order by x)
 where id = 'dm-media';

delete from horsegpt.feature_switches where key in (
  'messages_hd_media_on', 'messages_low_data_on', 'messages_live_photos_on', 'messages_video_notes_on', 'messages_voice_trim_on',
  'messages_playback_speed_on', 'messages_alt_text_on', 'messages_albums_on', 'messages_media_tab_on', 'messages_photo_search_on',
  'messages_scanning_on', 'messages_stickers_on');
delete from horsegpt.system_settings where key in (
  'messages_video_note_max_seconds', 'messages_standard_photo_px', 'messages_preview_px', 'messages_alt_text_max_chars',
  'messages_media_page');
