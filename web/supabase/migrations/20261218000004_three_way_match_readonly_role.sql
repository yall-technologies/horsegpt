-- Records a change made by hand on Dec 17, 2026 (~1:05 PM MT) with Kinnon's yes:
-- a read-only login the three-way-match check uses to read the database's list of changes.
-- The password is NOT here: it lives only in 1Password and GitHub secrets.
-- Safe to run again, and skips itself where the list of changes doesn't exist (test databases).
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'three_way_match_ro') then
    create role three_way_match_ro login;
  end if;
  if exists (select 1 from pg_namespace where nspname = 'supabase_migrations') then
    execute 'grant usage on schema supabase_migrations to three_way_match_ro';
    execute 'grant select on supabase_migrations.schema_migrations to three_way_match_ro';
  end if;
end $$;
