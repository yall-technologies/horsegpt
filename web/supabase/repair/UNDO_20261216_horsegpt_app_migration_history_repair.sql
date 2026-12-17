-- Undo for 20261216_horsegpt_app_migration_history_repair.sql: put the history back exactly as it was.
begin;
delete from supabase_migrations.schema_migrations where version >= '20261215';
insert into supabase_migrations.schema_migrations
  select * from supabase_migrations.schema_migrations_bak_20261216 where version >= '20261215';
commit;
