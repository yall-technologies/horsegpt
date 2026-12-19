-- Undo 20261216n. Restore the two boards from the backup CSV taken before apply
-- (MacBook ~/equine_load/backups/leaderboards_wpra_horses_pre_n_<ts>.csv), then drop the new pieces.
-- psql: delete from horsegpt_read.leaderboards where board in ('wpra_barrels','barrel_horses');
--       \copy horsegpt_read.leaderboards (board,season,rank,kind,src,ref,name,detail,money,results) from '<backup csv>' csv header
drop function if exists public.horsegpt_wpra_rider_seasons(text, text);
drop table if exists horsegpt_read.wpra_season_money;
drop table if exists barrel_db.wpra_world_standings;
alter table horsegpt_read.season_rules drop column if exists unplaced_counts_regex;
