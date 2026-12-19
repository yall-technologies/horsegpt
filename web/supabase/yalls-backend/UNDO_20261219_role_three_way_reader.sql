-- Undo for 20261219_role_three_way_reader.sql: removes the read-only login for the three-way check.
-- After this, the GitHub secret BACKEND_DB_URL_READONLY stops working (the match check reports it).
revoke select on supabase_migrations.schema_migrations from three_way_reader;
revoke usage on schema supabase_migrations from three_way_reader;
drop role if exists three_way_reader;
