-- Undo for 20261219_raw_tdc_sheet.sql: drops only the six tables that load made.
drop table raw.tdc_events;
drop table raw.tdc_classes;
drop table raw.tdc_producers;
drop table raw.tdc_platforms;
drop table raw.tdc_events_to_merge;
drop table raw.tdc_classes_sgp_to_merge;
