-- Undo for 20261219_raw_tdc_sheet.sql: drops only the six tables that load made.
drop table if exists raw.tdc_events;
drop table if exists raw.tdc_classes;
drop table if exists raw.tdc_producers;
drop table if exists raw.tdc_platforms;
drop table if exists raw.tdc_events_to_merge;
drop table if exists raw.tdc_classes_sgp_to_merge;
