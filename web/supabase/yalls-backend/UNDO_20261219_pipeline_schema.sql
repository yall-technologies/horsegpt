-- Undo for 20261219_pipeline_schema.sql: removes only what it added.
drop schema if exists pipeline cascade;
alter table barrel_db.results drop column if exists pulled_at;
