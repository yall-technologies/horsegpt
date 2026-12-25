-- Undo of 20261224_records_18_nightly_classes.sql: no nightly reading. What was read stays until the undos of records_15 and records_8.
begin;
select cron.unschedule('horsegpt-classes');
drop function records.read_classes();
commit;
