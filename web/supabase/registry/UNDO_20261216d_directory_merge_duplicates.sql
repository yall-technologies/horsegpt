-- Undo for 20261216d_directory_merge_duplicates.sql (yalls-backend). Restores every row that the merge changed
-- (kept rows and hidden copies) from the backup taken right before it, then drops the merge log.
-- Afterwards re-run section 4 of 20261216c_directory_enrich.sql to put the step-1 get function back
-- (and section 3 of 20261216_horsegpt_business_directory.sql for phone_match).
begin;
update horsegpt_read.businesses b set
  phones = k.phones, emails = k.emails, services = k.services, disciplines = k.disciplines, links = k.links,
  website = k.website, address = k.address, hours = k.hours, description = k.description, city = k.city,
  state = k.state, type_label = k.type_label, google_rating = k.google_rating, google_reviews = k.google_reviews,
  closed = k.closed, hidden = k.hidden, hidden_reason = k.hidden_reason
from horsegpt_read.businesses_bak_20261216d k
where k.listing_id = b.listing_id
  and b.listing_id in (select dup_id from horsegpt_read.listing_merge union select keep_id from horsegpt_read.listing_merge);
drop function if exists horsegpt_read.resolve_listing(text);
drop table if exists horsegpt_read.listing_merge;
commit;
