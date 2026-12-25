-- The read rules of two tables, written the same way as the rest. Adds one rule each; the older rules stay as they are.
-- Changes no row. Tests: rls_read_rules, rls_every_table.
-- Undo: supabase/undo/UNDO_20261223086700_horsegpt_read_rules.sql
create policy ai_specialists_read_admin on horsegpt.ai_specialists as restrictive for select to authenticated
  using ((select horsegpt.is_admin()));

create policy paper_field_maps_read_editor on horsegpt.paper_field_maps as restrictive for select to authenticated
  using ((select horsegpt.is_admin()) or horsegpt.can_edit_animal(animal_id));
