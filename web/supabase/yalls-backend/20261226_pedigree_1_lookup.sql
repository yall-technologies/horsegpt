-- One horse's pedigree and one parent's foals, found straight away. Today each of these reads all 3 million rows, and when the
-- records are busy that passes the 3 second limit and the page says the records did not answer. Runs on yalls-backend. Changes no row.
-- Undo: UNDO_20261226_pedigree_1_lookup.sql. Bundle: bundle_20261226_pedigree_1_lookup.yaml
begin;
set local lock_timeout = '10s';
create index allbreed_pedigree_horse on raw.allbreed_pedigree (horse_id);
create index allbreed_pedigree_parent on raw.allbreed_pedigree (upper(ancestor_name)) where path in ('S', 'D');
commit;
analyze raw.allbreed_pedigree;
