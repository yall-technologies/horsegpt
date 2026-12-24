-- Undoes 20261224105000. Ads stay as they are; which horse page each seller picked is dropped. Claims and claimed pages are untouched.
drop trigger if exists listings_owner_page_reset on horsegpt.listings;
drop function if exists horsegpt.reset_owner_page();
drop function if exists horsegpt.listing_owner_proof(uuid);
drop function if exists horsegpt.listing_owner_page_set(uuid, text);
alter table horsegpt.listings drop column if exists owner_page_slug;
