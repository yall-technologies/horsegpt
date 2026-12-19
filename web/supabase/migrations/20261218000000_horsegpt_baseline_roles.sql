-- Clean starting file, part 0: roles and extensions the structure needs. On live (Supabase) they already
-- exist, so this changes nothing there; it lets a plain test database build the same structure.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
  if not exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then create role supabase_auth_admin nologin; end if;
end $$;

-- Extensions the structure needs before it is built (column defaults use extensions.gen_random_bytes etc.)
create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists "uuid-ossp" with schema extensions;

-- yalls_id (the shared login layer). HorseGPT's structure links to it (trigger accounts_yalls_id_link),
-- so a fresh copy needs its table and function first; its read-only views come in part 2.
-- Read from live Dec 17; on live all of this already exists and this file is never run there.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'yalls_id_reader') then create role yalls_id_reader nologin; end if;
end $$;
create schema if not exists yalls_id;
grant usage on schema yalls_id to yalls_id_reader;
create table if not exists yalls_id.identity_links (
  yalls_id uuid not null,
  app text not null constraint identity_links_app_check check (app ~ '^[a-z][a-z0-9_]{1,40}$'),
  app_user_id uuid not null,
  linked_at timestamptz not null default now(),
  unlinked_at timestamptz,
  constraint identity_links_pkey primary key (app, app_user_id));
alter table yalls_id.identity_links enable row level security;
create or replace function yalls_id.link_horsegpt_account() returns trigger
  language plpgsql security definer set search_path to '' as $function$
begin
  insert into yalls_id.identity_links (yalls_id, app, app_user_id) values (new.user_id, 'horsegpt', new.user_id)
  on conflict do nothing;
  return new;
end $function$;
revoke all on function yalls_id.link_horsegpt_account() from public;
