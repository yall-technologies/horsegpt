-- Dec 19 2026: a login that can only read yalls-backend's list of changes, for the daily three-way check
-- (scripts/three_way_match.py backend_check, GitHub secret BACKEND_DB_URL_READONLY).
-- No password here: the role starts with no password (can't sign in). Live has log_statement=ddl, so the password
-- is never set with ALTER ROLE ... PASSWORD (that would log it): it is set from the Mac with psql \password (sent
-- as a SCRAM hash), kept in 1Password and piped into the GitHub secret without being printed.
-- Supabase's postgres login is not a superuser, so it may not name the superuser, replication, bypassrls,
-- createdb or createrole attributes at all (Postgres refuses, even to turn them off). A new role starts without
-- any of them; the check below stops the file if an existing three_way_reader has any of them.
-- Undo: UNDO_20261219_role_three_way_reader.sql.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'three_way_reader') then
    create role three_way_reader login noinherit connection limit 2;
  end if;
  if exists (select 1 from pg_roles where rolname = 'three_way_reader'
             and (rolsuper or rolreplication or rolbypassrls or rolcreatedb or rolcreaterole)) then
    raise exception 'three_way_reader exists with extra powers; run the undo first';
  end if;
end $$;
alter role three_way_reader noinherit connection limit 2;
alter role three_way_reader set default_transaction_read_only = on;
alter role three_way_reader set statement_timeout = '30s';
grant usage on schema supabase_migrations to three_way_reader;
grant select on supabase_migrations.schema_migrations to three_way_reader;
