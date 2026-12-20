-- Undo for migrations/20261220073000_horsegpt_roadmap_items.sql
drop function if exists horsegpt.studio_update_roadmap_item(uuid, text, boolean, boolean, boolean, boolean, boolean, text, text);
drop function if exists horsegpt.studio_create_roadmap_item(text, integer, text, text, text, text, text, text, text);
drop trigger if exists trg_roadmap_items_done_live_gate on horsegpt.roadmap_items;
drop function if exists horsegpt.roadmap_items_done_live_gate();
drop table if exists horsegpt.roadmap_items;
