-- Undo for 20261216200000_horsegpt_wave4_market.sql (HorseGPT APP project).
-- Export listings, inquiries, reviews, auctions, bids and featured-ad orders first if they hold rows you need.
-- Sales leads made by "contact seller" stay in horsegpt.sales_leads (source 'HorseGPT market'); delete them by hand if wanted.
-- Breedings made by booking requests stay (status 'booked'); only the five new columns are dropped.

-- 1. the every-minute job
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(j.jobid) from cron.job j where j.jobname = 'horsegpt-market-tick';
  end if;
end $$;

-- 2. functions (piece 4 to piece 1)
drop function if exists horsegpt.breeding_board(int);
drop function if exists horsegpt.stallion_booking_request(uuid, uuid, text, text, text, int, text);
drop function if exists horsegpt.stallion_directory(text, text, text, int);
drop trigger if exists breedings_links_guard on horsegpt.breedings;
drop function if exists horsegpt.guard_breeding_links();
drop function if exists horsegpt.breeding_contract_ok(uuid);

drop function if exists horsegpt.market_tick();
drop function if exists horsegpt.auction_lots_view(uuid);
drop function if exists horsegpt.place_bid(uuid, bigint, bigint);
drop function if exists horsegpt.auction_lot_set_reserve(uuid, bigint);

drop function if exists horsegpt.svc_feature_order_paid(uuid, text);
drop function if exists horsegpt.feature_listing_start(uuid, int);
drop function if exists horsegpt.my_listing_inquiries();
drop function if exists horsegpt.listing_shared_records(uuid);
drop function if exists horsegpt.listing_contact(uuid, text, text, bigint);
drop function if exists horsegpt.market_listing(uuid);
drop function if exists horsegpt.market_search(text, text, text, text, text, text, bigint, bigint, int, int, text, int, int);

-- 3. storage policies, then the bucket (objects first)
drop policy if exists horsegpt_listings_insert on storage.objects;
drop policy if exists horsegpt_listings_update on storage.objects;
drop policy if exists horsegpt_listings_delete on storage.objects;
drop policy if exists horsegpt_listings_select on storage.objects;
-- On Supabase, empty the "listings" bucket from the dashboard (or the storage API) before this delete;
-- direct deletes from storage.objects are refused there.
delete from storage.buckets where id = 'listings' and not exists (select 1 from storage.objects o where o.bucket_id = 'listings');

-- 4. tables (children first). Dropping a table drops its policies, triggers and indexes.
drop table if exists horsegpt.auction_bids;
drop table if exists horsegpt_lockbox.auction_bidders;
drop table if exists horsegpt_lockbox.auction_leaders;
drop table if exists horsegpt_lockbox.auction_reserves;
drop table if exists horsegpt.auction_lots;
drop table if exists horsegpt.auctions;
drop table if exists horsegpt_lockbox.listing_views;
drop table if exists horsegpt.listing_feature_orders;
drop table if exists horsegpt.seller_reviews;
drop table if exists horsegpt.listing_inquiries;
drop table if exists horsegpt.listing_alerts;
drop table if exists horsegpt.listing_saves;
drop table if exists horsegpt.listings;

-- 5. helper and guard functions (after the tables and policies that used them)
drop function if exists horsegpt.guard_auction();
drop function if exists horsegpt.guard_auction_lot();
drop function if exists horsegpt.is_auction_host(uuid);
drop function if exists horsegpt.can_view_auction(uuid);
drop function if exists horsegpt.guard_seller_review();
drop function if exists horsegpt.can_review_listing(uuid, uuid);
drop function if exists horsegpt.guard_listing_inquiry();
drop function if exists horsegpt.listing_photo_visible(text);
drop function if exists horsegpt.guard_listing();
drop function if exists horsegpt.listing_is_mine(uuid);
drop function if exists horsegpt.can_view_listing(uuid);
drop function if exists horsegpt.member_page_slug(uuid, uuid);
drop function if exists horsegpt.member_label(uuid, uuid);

-- 6. breedings columns (column grants go with them)
drop index if exists horsegpt.breedings_recipient_idx;
drop index if exists horsegpt.breedings_contract_idx;
alter table horsegpt.breedings
  drop column if exists recipient_name,
  drop column if exists recipient_animal_id,
  drop column if exists contract_id,
  drop column if exists fee_cents,
  drop column if exists fee_paid_cents;

-- 7. the settings row
delete from horsegpt.system_settings where key = 'featured_ad_prices';
