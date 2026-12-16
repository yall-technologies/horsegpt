-- Undo for 20261217120000_horsegpt_agent_actions.sql. DROPS the AI activity log (rows are lost: export first
-- if any exist). The records the AI made (horses, care, entries, ads) stay, as they live in their own tables.
begin;
drop function if exists horsegpt.agent_context();
drop table if exists horsegpt.agent_actions;
drop function if exists horsegpt.agent_actions_guard();
delete from supabase_migrations.schema_migrations where version = '20261217120000';
commit;
