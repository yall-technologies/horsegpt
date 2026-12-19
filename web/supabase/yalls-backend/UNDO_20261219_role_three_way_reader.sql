-- Undo for 20261219_role_three_way_reader.sql: removes the read-only login for the three-way check. Safe to re-run:
-- stops new sign-ins, ends its open sessions, drops anything granted to it, then the role.
-- After this, the GitHub secret BACKEND_DB_URL_READONLY stops working (the match check reports it).
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'three_way_reader') then
    alter role three_way_reader nologin;
    perform pg_terminate_backend(pid) from pg_stat_activity where usename = 'three_way_reader';
    drop owned by three_way_reader;
    drop role three_way_reader;
  end if;
end $$;
