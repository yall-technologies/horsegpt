-- Undo for 20261216c_directory_enrich.sql (yalls-backend). Run in one transaction, then re-run section 3 of
-- 20261216_horsegpt_business_directory.sql to put the earlier lookup functions back.
begin;
update horsegpt_read.businesses b set website = s.website_before from horsegpt_read.listing_social_site s
 where s.listing_id = b.listing_id;
drop function if exists public.horsegpt_business_search(text, text, text, text, text, integer, integer, text, text, text, boolean);
drop function if exists public.horsegpt_business_get(text, text);
drop function if exists public.horsegpt_business_facets(text);
drop index if exists horsegpt_read.businesses_services_idx;
drop table if exists horsegpt_read.listing_social_site, horsegpt_read.listing_google;
alter table horsegpt_read.businesses drop column if exists services, drop column if exists google_rating,
  drop column if exists google_reviews, drop column if exists closed;
commit;
-- Note: links added from moved websites stay in the links column (harmless duplicates of the restored website).
