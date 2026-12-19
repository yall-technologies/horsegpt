-- Undo for 20261219147000_horsegpt_my_horses_media.sql (My Horses W12 Photos tab). Removes the functions, the storage
-- read rule, the table's read policy and the two settings. horse_media and its rows stay (unused); files stay in their
-- buckets in each member's own folder.
drop function if exists horsegpt.horse_media_set(uuid, text, text);
drop function if exists horsegpt.horse_media_add(uuid, text, text, integer, text);
drop policy if exists "horsegpt_horse_media_records_select" on storage.objects;
drop policy if exists horse_media_read on horsegpt.horse_media;
delete from horsegpt.system_settings where key in ('horse_video_max_mb', 'horse_media_page');
