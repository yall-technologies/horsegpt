-- Undo for 20261219_role_three_way_reader.sql: removes the read-only login for the three-way check. Safe to re-run:
-- stops new sign-ins, ends its open sessions, takes back the two grants the apply file gave, then drops the role.
-- (Not DROP OWNED: Supabase's postgres login isn't a member of the role, so Postgres refuses it; the role owns nothing.)
-- After this, the GitHub secret BACKEND_DB_URL_READONLY stops working (the match check reports it).
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'three_way_reader') then
    alter role three_way_reader nologin;
    perform pg_terminate_backend(pid) from pg_stat_activity where usename = 'three_way_reader';
    revoke select on supabase_migrations.schema_migrations from three_way_reader;
    revoke usage on schema supabase_migrations from three_way_reader;
    drop role three_way_reader;
  end if;
end $$;
