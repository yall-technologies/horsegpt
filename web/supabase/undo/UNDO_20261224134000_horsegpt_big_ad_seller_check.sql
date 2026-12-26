-- Undoes 20261224134000. Any member can put any number of high-price ads live again. No ad is changed. The column big_live_at stays, unused.
drop trigger if exists zz_guard_big_ad on horsegpt.listings;
drop function if exists horsegpt.guard_big_ad();
drop function if exists horsegpt.listing_is_big(bigint, text);
delete from horsegpt.setting_definitions where key in ('big_ad_needs_cell', 'big_ad_over_cents', 'big_ads_per_day');
delete from horsegpt.system_settings where key in ('big_ad_needs_cell', 'big_ad_over_cents', 'big_ads_per_day');
