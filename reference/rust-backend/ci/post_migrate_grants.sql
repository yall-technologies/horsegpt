-- Post-migration grants for ephemeral CI roles (run after migrate-up with AUTH_STUB=1).

-- Ensure FORCE RLS even if an older 0002 without FORCE was applied.
alter table public.orgs force row level security;
alter table public.org_members force row level security;
alter table public.profiles force row level security;
alter table public.horses force row level security;
alter table public.horse_relationships force row level security;
alter table public.conversations force row level security;
alter table public.messages force row level security;

grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant select on all tables in schema public to anon;
grant usage, select on all sequences in schema public to authenticated, anon, service_role;
grant execute on all functions in schema public to authenticated, anon, service_role;
grant select on auth.users to authenticated, service_role;
grant insert, update, delete on auth.users to service_role;
-- Authenticated tests insert seed users via SET ROLE service_role or as table owner.
grant insert on auth.users to authenticated;
