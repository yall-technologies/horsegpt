-- Undo for bundles/20261219_history_switch.sql: puts the old 132-entry list back exactly, from the record table.
begin;
do $$ begin
  if to_regclass('supabase_migrations.schema_migrations_record_20261219') is null then
    raise exception 'no record table: the switch never ran, nothing to undo';
  end if;
end $$;
delete from supabase_migrations.schema_migrations;
insert into supabase_migrations.schema_migrations select * from supabase_migrations.schema_migrations_record_20261219;
drop table supabase_migrations.schema_migrations_record_20261219;
commit;
