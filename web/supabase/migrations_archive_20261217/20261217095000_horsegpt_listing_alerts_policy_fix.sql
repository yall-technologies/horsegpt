-- Two fixes to the Wave 4 marketplace grants and policies (found by the click-through tests).
-- 1. Saved searches could not be saved: the insert policy on horsegpt.listing_alerts counted the member's rows in
-- listing_alerts itself, and Postgres refuses that ("infinite recursion detected in policy"). The count now goes
-- through a small function that runs without row security. Same rule as before: at most 20 saved searches each.
--
-- UNDO:
--   drop policy listing_alerts_insert on horsegpt.listing_alerts;
--   create policy listing_alerts_insert on horsegpt.listing_alerts for insert to authenticated
--     with check (owner_id = (select auth.uid()) and horsegpt.is_member()
--       and (select count(*) from horsegpt.listing_alerts a where a.owner_id = (select auth.uid())) < 20);
--   drop function horsegpt.my_listing_alert_count();

create or replace function horsegpt.my_listing_alert_count()
returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::integer from horsegpt.listing_alerts a where a.owner_id = (select auth.uid());
$$;
revoke all on function horsegpt.my_listing_alert_count() from public, anon;
grant execute on function horsegpt.my_listing_alert_count() to authenticated;

drop policy if exists listing_alerts_insert on horsegpt.listing_alerts;
create policy listing_alerts_insert on horsegpt.listing_alerts for insert to authenticated
  with check (owner_id = (select auth.uid()) and horsegpt.is_member() and horsegpt.my_listing_alert_count() < 20);

-- Posting an ad could not be saved either: the form picks the new ad's id (its photos are filed under it) and sends
-- it with the insert, but members were only granted the other columns ("permission denied for table listings").
-- An id can be set when the ad is made, never changed after.
--   UNDO: revoke insert (id) on horsegpt.listings from authenticated;
grant insert (id) on horsegpt.listings to authenticated;
