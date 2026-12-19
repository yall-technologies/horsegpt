-- Dec 19 2026: a login that can only read yalls-backend's list of changes, for the daily three-way check
-- (scripts/three_way_match.py backend_check, GitHub secret BACKEND_DB_URL_READONLY).
-- No password here: the role starts with no password (can't sign in). The password is set in a separate
-- step on the Mac that generates it, stores it in 1Password and pipes it into the GitHub secret, never printed.
-- Undo: UNDO_20261219_role_three_way_reader.sql.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'three_way_reader') then
    create role three_way_reader login nosuperuser nocreatedb nocreaterole noinherit noreplication
      connection limit 2;
  end if;
end $$;
alter role three_way_reader set default_transaction_read_only = on;
alter role three_way_reader set statement_timeout = '30s';
grant usage on schema supabase_migrations to three_way_reader;
grant select on supabase_migrations.schema_migrations to three_way_reader;
