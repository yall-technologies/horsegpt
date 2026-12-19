-- Undo for migrations/20261219181500_horsegpt_roadmap_items.sql: removes the roadmap mirror table only.
-- The roadmap itself stays in git (.blueprint/roadmap/*.yaml). Nothing else is touched.
drop table horsegpt.roadmap_items;
