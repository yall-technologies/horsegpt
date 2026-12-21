-- Lane 5: Open Ag network, connection strings, answer rewards, public API meter. Additive.
-- Undo: supabase/undo/UNDO_20261221034400_horsegpt_lane5_open_ag.sql

create table if not exists horsegpt.open_ag_tools (
  id uuid primary key default gen_random_uuid(),
  tool_key text not null unique,
  app_id text not null,
  mcp_name text not null,
  enabled boolean not null default true,
  risk_tier text not null default 'read' check (risk_tier in ('read', 'navigate', 'safe_write', 'high_risk_write'))
);
create index if not exists idx_open_ag_tools_app on horsegpt.open_ag_tools (app_id, enabled);
alter table horsegpt.open_ag_tools enable row level security;
alter table horsegpt.open_ag_tools force row level security;
drop policy if exists open_ag_tools_read on horsegpt.open_ag_tools;
create policy open_ag_tools_read on horsegpt.open_ag_tools
  for select to authenticated using ((select auth.uid()) is not null);
drop policy if exists open_ag_tools_admin on horsegpt.open_ag_tools;
create policy open_ag_tools_admin on horsegpt.open_ag_tools
  for update to authenticated
  using (horsegpt.is_admin() and (select auth.uid()) is not null)
  with check (horsegpt.is_admin() and (select auth.uid()) is not null);
revoke all on horsegpt.open_ag_tools from public, anon, authenticated;
grant select, update on horsegpt.open_ag_tools to authenticated;

insert into horsegpt.open_ag_tools (tool_key, app_id, mcp_name, enabled, risk_tier)
select 'mcp_' || replace(a, '-', '_'), a, 'mcp_' || replace(a, '-', '_'), true, 'read'
  from unnest(array[
    'chat-ai','my-horses','horse-health','today-reminders','events-entries','money','invites-affiliates',
    'admin-studio','admin-support','knowledge-vaults','proactive-ai','open-ag','ingestion'
  ]) as a
on conflict (tool_key) do nothing;

create table if not exists horsegpt.open_ag_circles (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null,
  connection_code text not null unique,
  circle_name text not null,
  status text not null default 'active' check (status in ('active', 'closed')),
  created_at timestamptz not null default now()
);
create index if not exists idx_open_ag_circles_owner on horsegpt.open_ag_circles (owner_user_id, status);
alter table horsegpt.open_ag_circles enable row level security;
alter table horsegpt.open_ag_circles force row level security;
drop policy if exists open_ag_circles_own on horsegpt.open_ag_circles;
create policy open_ag_circles_own on horsegpt.open_ag_circles
  for select to authenticated using (owner_user_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.open_ag_circles from public, anon, authenticated;
grant select on horsegpt.open_ag_circles to authenticated;

create table if not exists horsegpt.open_ag_web_finds (
  id uuid primary key default gen_random_uuid(),
  thing_uuid uuid not null,
  source_url text not null,
  fact_key text not null,
  verified boolean not null default false,
  owner_user_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists idx_open_ag_web_finds_thing on horsegpt.open_ag_web_finds (thing_uuid, verified);
create index if not exists idx_open_ag_web_finds_owner on horsegpt.open_ag_web_finds (owner_user_id);
alter table horsegpt.open_ag_web_finds enable row level security;
alter table horsegpt.open_ag_web_finds force row level security;
drop policy if exists open_ag_web_finds_read on horsegpt.open_ag_web_finds;
create policy open_ag_web_finds_read on horsegpt.open_ag_web_finds
  for select to authenticated
  using (verified = true or owner_user_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.open_ag_web_finds from public, anon, authenticated;
grant select on horsegpt.open_ag_web_finds to authenticated;

create table if not exists horsegpt.answer_reward_credits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  gap_key text not null,
  credits integer not null default 1,
  status text not null default 'open' check (status in ('open', 'awarded', 'skipped')),
  created_at timestamptz not null default now()
);
create index if not exists idx_answer_reward_credits_user on horsegpt.answer_reward_credits (user_id, status);
alter table horsegpt.answer_reward_credits enable row level security;
alter table horsegpt.answer_reward_credits force row level security;
drop policy if exists answer_reward_credits_own on horsegpt.answer_reward_credits;
create policy answer_reward_credits_own on horsegpt.answer_reward_credits
  for select to authenticated using (user_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.answer_reward_credits from public, anon, authenticated;
grant select on horsegpt.answer_reward_credits to authenticated;

create table if not exists horsegpt.public_api_keys (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null,
  key_hash text not null unique,
  label text not null,
  daily_used integer not null default 0,
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists idx_public_api_keys_owner on horsegpt.public_api_keys (owner_user_id, enabled);
alter table horsegpt.public_api_keys enable row level security;
alter table horsegpt.public_api_keys force row level security;
drop policy if exists public_api_keys_own on horsegpt.public_api_keys;
create policy public_api_keys_own on horsegpt.public_api_keys
  for select to authenticated using (owner_user_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.public_api_keys from public, anon, authenticated;
grant select on horsegpt.public_api_keys to authenticated;

create table if not exists horsegpt.public_api_meter (
  id uuid primary key default gen_random_uuid(),
  key_id uuid not null references horsegpt.public_api_keys(id),
  owner_user_id uuid not null,
  route text not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_public_api_meter_owner on horsegpt.public_api_meter (owner_user_id, created_at desc);
create index if not exists idx_public_api_meter_key on horsegpt.public_api_meter (key_id, created_at desc);
alter table horsegpt.public_api_meter enable row level security;
alter table horsegpt.public_api_meter force row level security;
drop policy if exists public_api_meter_own on horsegpt.public_api_meter;
create policy public_api_meter_own on horsegpt.public_api_meter
  for select to authenticated using (owner_user_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.public_api_meter from public, anon, authenticated;
grant select on horsegpt.public_api_meter to authenticated;

grant select, update on horsegpt.public_api_keys to service_role;
grant select, insert, delete on horsegpt.public_api_meter to service_role;
grant select on horsegpt.ai_runtime_settings to service_role;

create or replace function horsegpt.api_as_owner(p_owner uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('request.jwt.claim.sub', p_owner::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_owner::text, 'role', 'authenticated')::text, true);
end $$;

create or replace function horsegpt.api_chat_quota(p_owner uuid)
returns text language plpgsql security definer set search_path = '' as $$
begin
  perform horsegpt.api_as_owner(p_owner);
  return horsegpt.chat_quota();
end $$;

create or replace function horsegpt.api_chat_new(p_owner uuid, p_title text)
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  perform horsegpt.api_as_owner(p_owner);
  return horsegpt.chat_new(p_title);
end $$;

create or replace function horsegpt.api_chat_messages(p_owner uuid, p_conversation uuid)
returns table (
  id uuid, role text, content text, citations jsonb, actions jsonb, created_at timestamptz, model text, job text, status text,
  followups jsonb, attachments uuid[], data_as_of date, language text, sources_used text[], author_name text
) language plpgsql security definer set search_path = '' as $$
begin
  perform horsegpt.api_as_owner(p_owner);
  return query select * from horsegpt.chat_messages(p_conversation);
end $$;

create or replace function horsegpt.api_chat_add_message(
  p_owner uuid, p_conversation uuid, p_role text, p_content text, p_citations jsonb, p_actions jsonb, p_model text
) returns uuid language plpgsql security definer set search_path = '' as $$
begin
  perform horsegpt.api_as_owner(p_owner);
  return horsegpt.chat_add_message(p_conversation, p_role, p_content, p_citations, p_actions, p_model);
end $$;

create or replace function horsegpt.api_chat_stop_clear(p_owner uuid, p_conversation uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform horsegpt.api_as_owner(p_owner);
  perform horsegpt.chat_stop_clear(p_conversation);
end $$;

create or replace function horsegpt.api_chat_stop_check(p_owner uuid, p_conversation uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform horsegpt.api_as_owner(p_owner);
  return horsegpt.chat_stop_check(p_conversation);
end $$;

revoke all on function horsegpt.api_as_owner(uuid) from public, anon, authenticated;
revoke all on function horsegpt.api_chat_quota(uuid) from public, anon, authenticated;
revoke all on function horsegpt.api_chat_new(uuid, text) from public, anon, authenticated;
revoke all on function horsegpt.api_chat_messages(uuid, uuid) from public, anon, authenticated;
revoke all on function horsegpt.api_chat_add_message(uuid, uuid, text, text, jsonb, jsonb, text) from public, anon, authenticated;
revoke all on function horsegpt.api_chat_stop_clear(uuid, uuid) from public, anon, authenticated;
revoke all on function horsegpt.api_chat_stop_check(uuid, uuid) from public, anon, authenticated;
grant execute on function horsegpt.api_chat_quota(uuid) to service_role;
grant execute on function horsegpt.api_chat_new(uuid, text) to service_role;
grant execute on function horsegpt.api_chat_messages(uuid, uuid) to service_role;
grant execute on function horsegpt.api_chat_add_message(uuid, uuid, text, text, jsonb, jsonb, text) to service_role;
grant execute on function horsegpt.api_chat_stop_clear(uuid, uuid) to service_role;
grant execute on function horsegpt.api_chat_stop_check(uuid, uuid) to service_role;
