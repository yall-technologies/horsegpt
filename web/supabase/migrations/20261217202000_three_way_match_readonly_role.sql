-- Records a change made by hand on Dec 17, 2026 (~1:05 PM MT) with Kinnon's yes:
-- a read-only login the three-way-match check uses to read the database's list of changes.
-- The password is NOT here: it lives only in 1Password and GitHub secrets.
-- Safe to run again: creates the role only if it is missing, and grants read on one table only.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'three_way_match_ro') then
    create role three_way_match_ro login;
  end if;
end $$;
grant usage on schema supabase_migrations to three_way_match_ro;
grant select on supabase_migrations.schema_migrations to three_way_match_ro;
