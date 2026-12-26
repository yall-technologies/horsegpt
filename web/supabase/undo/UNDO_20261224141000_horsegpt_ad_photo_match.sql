-- Undoes 20261224141000. Ads go live without their photos being compared. No ad is changed; the photo prints and staff's answers are dropped.
drop policy if exists horsegpt_listings_keep_checked_insert on storage.objects;
drop policy if exists horsegpt_listings_keep_checked_update on storage.objects;
drop trigger if exists zz_guard_ad_photos on horsegpt.listings;
drop function if exists horsegpt.guard_ad_photos();
drop function if exists horsegpt.ad_photo_locked(text);
drop function if exists horsegpt.admin_photo_match_decide(uuid, text, text);
drop function if exists horsegpt.ad_photos_unread(integer);
drop function if exists horsegpt.ad_photo_hold(uuid);
drop function if exists horsegpt.ad_photo_match(text, uuid, uuid, uuid);
drop function if exists horsegpt.ad_photo_check_on();
delete from core.node_sources where home_table = 'listing_photo_hashes';
drop table if exists horsegpt.listing_photo_hashes;
delete from horsegpt.setting_definitions where key in ('ad_photo_match', 'ad_photo_match_bits');
delete from horsegpt.system_settings where key in ('ad_photo_match', 'ad_photo_match_bits');
