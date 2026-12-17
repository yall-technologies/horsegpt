-- Undo for 20261216300000_horsegpt_riding_tools (applied live 2026-12-16 ~07:13Z from the MacBook, one transaction).
-- Backup taken right before: MacBook ~/equine_load/backups/horsegpt_app_full_20261216T0707Z_pre_riding_tools_300000.dump
-- Removes the riding-tools tables (and any rows members saved in them since) and the helper function.
begin;
drop table if exists horsegpt.horse_uses, horsegpt.horse_limits, horsegpt.arena_layouts, horsegpt.goal_logs, horsegpt.goals, horsegpt.member_settings;
drop function if exists horsegpt.owns_animal(uuid);
delete from supabase_migrations.schema_migrations where version = '20261216300000';
commit;
