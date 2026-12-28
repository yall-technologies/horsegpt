-- Photos on a business page and on a review open for the members who can see that page or that review, and for nobody else.
-- The rule in 20261225139905 opens a photo only for the kinds of record it lists. The shared file 20261226190000 asks this function there.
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
