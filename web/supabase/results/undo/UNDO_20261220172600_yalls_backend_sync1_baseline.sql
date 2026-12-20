-- Undo for migrations/20261220172600_yalls_backend_sync1_baseline.sql (yalls-backend).
-- The baseline only checked that the change list exists. It did not create tables or roles.
-- Remove the recorded version if this file is run by hand after a pipeline apply.
delete from supabase_migrations.schema_migrations where version = '20261220172600';
