-- Undo for 20261219_records_1_registry.sql, _2_places.sql and _3_fill_and_asks.sql: removes only what they
-- added (the whole records schema). Nothing outside records was changed by them.
drop schema if exists records cascade;
