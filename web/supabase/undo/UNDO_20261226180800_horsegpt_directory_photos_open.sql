-- Undo for 20261226180800_horsegpt_directory_photos_open: takes the new function and indexes away. Run after the undo of 20261226190000, which puts the photo rule back.
-- No photo and no saved row changes.
begin;
drop function if exists horsegpt.biz_photo_open(text);
drop index if exists horsegpt.biz_reviews_photos_idx;
drop index if exists horsegpt.biz_photos_path_idx;
commit;
