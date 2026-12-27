-- Takes the photo rule off again. No photo and no saved row changes.
drop policy if exists horsegpt_photos_follow_record on storage.objects;
drop trigger if exists event_sponsors_photo_attach on horsegpt.event_sponsors;
drop trigger if exists events_photo_attach on horsegpt.events;
drop trigger if exists rehoming_photo_attach on horsegpt.rehoming_listings;
drop trigger if exists fundraisers_photo_attach on horsegpt.fundraisers;
drop trigger if exists profiles_photo_attach on horsegpt.profiles;
drop function if exists horsegpt.photo_may_attach();
drop function if exists horsegpt.photo_on_my_event(text);
drop function if exists horsegpt.photo_open(text);
drop function if exists horsegpt.photo_on_member(text);
drop index if exists horsegpt.events_map_idx;
drop index if exists horsegpt.events_flyer_idx;
drop index if exists horsegpt.rehoming_photo_idx;
drop index if exists horsegpt.fundraisers_photo_idx;
drop index if exists horsegpt.profiles_photo_idx;
drop index if exists horsegpt.animal_photos_path_idx;
drop index if exists horsegpt.animals_photo_idx;
drop index if exists horsegpt.accounts_photo_idx;
