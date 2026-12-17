-- Undo for 20261217130000_horsegpt_chat_stop_ai_cost.sql. Drops the Stop-request table (rows are only short-lived flags).
begin;
drop function if exists horsegpt.svc_ai_month_cost();
drop function if exists horsegpt.chat_stop_check(uuid);
drop function if exists horsegpt.chat_stop_clear(uuid);
drop function if exists horsegpt.chat_stop_request(uuid);
drop table if exists horsegpt.chat_stops;
delete from supabase_migrations.schema_migrations where version = '20261217130000';
commit;
