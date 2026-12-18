-- Hide test-account rows from real members on fundraisers, rehoming listings and auction lots
-- (same rule as listings/auctions: horsegpt.test_row_visible(owner)). Undo: supabase/undo/UNDO_20261217250000_horsegpt_hide_test_more.sql
drop policy if exists fundraisers_hide_test on horsegpt.fundraisers;
create policy fundraisers_hide_test on horsegpt.fundraisers as restrictive for select to authenticated
  using (horsegpt.test_row_visible(created_by));
drop policy if exists rehoming_listings_hide_test on horsegpt.rehoming_listings;
create policy rehoming_listings_hide_test on horsegpt.rehoming_listings as restrictive for select to authenticated
  using (horsegpt.test_row_visible(owner_id));
-- A lot is visible only when its auction is (auctions already hides test hosts under row security).
drop policy if exists auction_lots_hide_test on horsegpt.auction_lots;
create policy auction_lots_hide_test on horsegpt.auction_lots as restrictive for select to authenticated
  using (exists (select 1 from horsegpt.auctions a where a.id = auction_id));
