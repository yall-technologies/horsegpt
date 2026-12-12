-- Ephemeral Postgres stub for CI / local RLS tests (NOT for production Supabase).
-- Mimics the auth.users + auth.uid() surface Supabase provides.

create schema if not exists auth;

create table if not exists auth.users (
  id uuid primary key,
  email text,
  created_at timestamptz not null default now()
);

-- Supabase-compatible: JWT `sub` claim as uuid.
create or replace function auth.uid()
returns uuid
language sql
stable
as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin bypassrls;
  end if;
end
$$;

grant usage on schema public to anon, authenticated, service_role;
grant usage on schema auth to anon, authenticated, service_role;

-- Table/sequence grants: RLS still decides rows. service_role bypasses RLS.
alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated, anon, service_role;
alter default privileges in schema public
  grant usage, select on sequences to authenticated, anon, service_role;
