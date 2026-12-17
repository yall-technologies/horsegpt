-- UNDO for 20261217300010_horsegpt_stallion_semen_log.sql. Removes the semen log table (and the log rows in it).
-- Calendar items made from it are closed first so they do not point at nothing.
begin;
update horsegpt.calendar_events set status = 'done' where source_table = 'stallion_semen_log' and status = 'open';
drop table if exists horsegpt.stallion_semen_log;
commit;
