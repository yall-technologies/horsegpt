-- Undo for registry/20261220_business_search_load.sql
drop index if exists horsegpt_read.businesses_group_idx;
drop index if exists horsegpt_read.businesses_closed_idx;
drop index if exists horsegpt_read.businesses_city_trgm_idx;
