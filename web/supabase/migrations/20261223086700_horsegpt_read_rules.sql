-- The read rules of two tables, written the same way as the rest. Changes no row. Tests: rls_read_rules, rls_every_table.
-- Undo: supabase/undo/UNDO_20261223086700_horsegpt_read_rules.sql
alter policy ai_specialists_read on horsegpt.ai_specialists
  using ((select horsegpt.is_admin()));

alter policy paper_field_maps_admin on horsegpt.paper_field_maps
  using ((select horsegpt.is_admin()) or horsegpt.can_edit_animal(animal_id));
