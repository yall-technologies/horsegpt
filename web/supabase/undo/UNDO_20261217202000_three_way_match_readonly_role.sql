-- Undo: remove the three-way-match read-only login.
revoke select on supabase_migrations.schema_migrations from three_way_match_ro;
revoke usage on schema supabase_migrations from three_way_match_ro;
drop role if exists three_way_match_ro;
