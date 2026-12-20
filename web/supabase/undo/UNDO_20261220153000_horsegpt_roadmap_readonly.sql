-- Undo for migrations/20261220153000_horsegpt_roadmap_readonly.sql
drop policy if exists roadmap_items_match_ro on horsegpt.roadmap_items;
revoke select on horsegpt.roadmap_items from three_way_match_ro;
revoke usage on schema horsegpt from three_way_match_ro;
