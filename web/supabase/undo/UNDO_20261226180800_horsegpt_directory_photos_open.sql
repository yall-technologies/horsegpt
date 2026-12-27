-- Undo for 20261226180800_horsegpt_directory_photos_open: puts the photo rule back as 20261225139905 made it, then takes the new function and indexes away.
-- No photo and no saved row changes.
begin;
create or replace function horsegpt.photo_open(p_name text)
returns boolean language sql stable security invoker set search_path = '' as $$
  select split_part(coalesce(p_name, ''), '/', 1) = (select auth.uid())::text
      or horsegpt.photo_on_member(p_name)
      or exists (select 1 from horsegpt.animals a where a.photo_path = p_name)
      or exists (select 1 from horsegpt.animal_photos p where p.path = p_name)
      or exists (select 1 from horsegpt.profiles p where p.photo_path = p_name)
      or exists (select 1 from horsegpt.fundraisers f where f.photo_path = p_name)
      or exists (select 1 from horsegpt.rehoming_listings r where r.photo_path = p_name)
      or exists (select 1 from horsegpt.events e where e.flyer_path = p_name)
      or exists (select 1 from horsegpt.events e where e.venue_map_path = p_name)
      or exists (select 1 from horsegpt.event_sponsors s where s.logo_path = p_name)
      or exists (select 1 from horsegpt.horse_alerts_open() x where x.photo = p_name);
$$;
drop function if exists horsegpt.biz_photo_open(text);
drop index if exists horsegpt.biz_reviews_photos_idx;
drop index if exists horsegpt.biz_photos_path_idx;
commit;
