-- Photos on a business page and on a review open for the members who can see that page or that review, and for nobody else.
-- The rule in 20261225139905 opens a photo only for the kinds of record it lists. This adds the directory's two kinds to it.
-- Undo: web/supabase/undo/UNDO_20261226180800_horsegpt_directory_photos_open.sql
create index if not exists biz_photos_path_idx on horsegpt.biz_photos (path);
create index if not exists biz_reviews_photos_idx on horsegpt.biz_reviews using gin (photos);

-- The same tests as biz_page and biz_reviews_of, so a photo opens exactly where it is shown. A review staff hid, or one
-- taken down, keeps its photos shut. Members reach their own photos through photo_open.
create or replace function horsegpt.biz_photo_open(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and (
    exists (select 1 from horsegpt.biz_photos h where h.path = p_name
              and (horsegpt.runs_business(h.profile_id) or (horsegpt.biz_shown(h.profile_id) and not horsegpt.blocked_either(h.added_by))))
    or exists (select 1 from horsegpt.biz_reviews r where r.photos @> array[p_name] and r.hidden_at is null and r.dropped_at is null
              and horsegpt.flag_on('directory_reviews') and (horsegpt.biz_shown(r.profile_id) or horsegpt.runs_business(r.profile_id))
              and horsegpt.account_active(r.reviewer_id) and not horsegpt.blocked_either(r.reviewer_id) and horsegpt.test_row_visible(r.reviewer_id)));
$$;
revoke all on function horsegpt.biz_photo_open(text) from public, anon;
grant execute on function horsegpt.biz_photo_open(text) to authenticated, service_role;

-- Same function as 20261225139905 plus the last line. Another app that rewrites it must keep that line.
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
      or exists (select 1 from horsegpt.horse_alerts_open() x where x.photo = p_name)
      or horsegpt.biz_photo_open(p_name);
$$;
