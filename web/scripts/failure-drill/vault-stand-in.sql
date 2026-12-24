-- Test copies only: Supabase keeps the AI accounts' keys in its Vault, which plain Postgres doesn't have.
-- This stand-in holds made-up keys so the drill can ask the fake AI a question. Never run on a real database.
create schema if not exists vault;
create table if not exists vault.decrypted_secrets (id uuid default gen_random_uuid(), name text unique, decrypted_secret text);
create or replace function vault.create_secret(p_secret text, p_name text) returns uuid language sql as
$$ insert into vault.decrypted_secrets (name, decrypted_secret) values (p_name, p_secret) returning id $$;
