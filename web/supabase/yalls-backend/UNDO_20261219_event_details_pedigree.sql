-- Undo for 20261219_event_details_pedigree.sql: removes only the three tables it created.
drop table if exists barrel_db.horse_pedigree_links;
drop table if exists barrel_db.run_extras;
drop table if exists barrel_db.event_details;
