-- yalls-backend (wrzrymnfrtfskgvzbkwh) SYNC-1 baseline. S-0-01-07.
-- Hosted Supabase already keeps supabase_migrations.schema_migrations. This file is the first
-- tracked pipeline version. It changes no results tables, functions, or rows.
-- Pre-SYNC-1 SQL stays in web/supabase/registry/ and web/supabase/yalls-backend/.
-- The match login is the GitHub secret YALLS_BACKEND_DB_URL_READONLY (password is not in git).
-- CREATE ROLE is refused by the pipeline scan, so this file does not create three_way_match_ro.
do $$
begin
  if to_regclass('supabase_migrations.schema_migrations') is null then
    raise exception 'supabase_migrations.schema_migrations is missing on yalls-backend';
  end if;
end $$;
