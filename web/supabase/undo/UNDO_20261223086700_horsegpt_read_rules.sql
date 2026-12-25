-- Undo 20261223086700: takes the two added read rules off. The older rules were never touched. No rows change.
drop policy if exists ai_specialists_read_admin on horsegpt.ai_specialists;
drop policy if exists paper_field_maps_read_editor on horsegpt.paper_field_maps;
