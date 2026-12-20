-- Let the three-way-match read-only login read live roadmap status (S-0-03-08).
-- The role already exists and can read supabase_migrations.schema_migrations.
-- It had no USAGE on horsegpt, so CI builder/next.py failed with permission denied.
-- Forced row security stays on: this policy lets only that login SELECT the rows.
-- Undo: supabase/undo/UNDO_20261220153000_horsegpt_roadmap_readonly.sql

grant usage on schema horsegpt to three_way_match_ro;
grant select on horsegpt.roadmap_items to three_way_match_ro;
create policy roadmap_items_match_ro on horsegpt.roadmap_items
  for select to three_way_match_ro using (true);
