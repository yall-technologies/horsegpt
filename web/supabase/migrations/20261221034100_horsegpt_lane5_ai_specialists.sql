-- Lane 5: Center Router specialists, tool tiers, hot paths, runtime dials. Additive.
-- Undo: supabase/undo/UNDO_20261221034100_horsegpt_lane5_ai_specialists.sql

create table if not exists horsegpt.ai_specialists (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9_]{2,40}$'),
  label text not null,
  system_prompt text not null,
  model_route text not null default 'fast',
  allowed_tool_keys text[] not null default '{}',
  max_hops integer not null default 1,
  enabled boolean not null default true,
  owner_only boolean not null default false,
  host text not null default 'horsegpt.com',
  parallel_slot integer not null default 1,
  status text not null default 'active' check (status in ('active', 'paused')),
  updated_at timestamptz not null default now()
);
create index if not exists idx_ai_specialists_enabled on horsegpt.ai_specialists (enabled, status);
create index if not exists idx_ai_specialists_host on horsegpt.ai_specialists (host, owner_only);
alter table horsegpt.ai_specialists enable row level security;
alter table horsegpt.ai_specialists force row level security;
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'horsegpt' and tablename = 'ai_specialists' and policyname = 'ai_specialists_read'
  ) then
    create policy ai_specialists_read on horsegpt.ai_specialists
      for select to authenticated
      using (
        (select auth.uid()) is not null
        and (owner_only = false or horsegpt.is_admin())
      );
  end if;
end $$;
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'horsegpt' and tablename = 'ai_specialists' and policyname = 'ai_specialists_admin_write'
  ) then
    create policy ai_specialists_admin_write on horsegpt.ai_specialists
      for update to authenticated
      using (horsegpt.is_admin() and (select auth.uid()) is not null)
      with check (horsegpt.is_admin() and (select auth.uid()) is not null);
  end if;
end $$;
revoke all on horsegpt.ai_specialists from public, anon, authenticated;
grant select, update on horsegpt.ai_specialists to authenticated;
grant select on horsegpt.ai_specialists to service_role;

insert into horsegpt.ai_specialists
  (slug, label, system_prompt, model_route, allowed_tool_keys, max_hops, enabled, owner_only, host, parallel_slot)
values
  ('barn_equine', 'Barn and equine', 'Answer barn care, feed, and horse status from the member graph.', 'fast',
    array['open_screen','check_horse_status','log_care_or_feed','add_reminder','search_graph'], 1, true, false, 'horsegpt.com', 1),
  ('show_sport', 'Show and sport', 'Answer entries, draws, and rule questions with citations.', 'fast',
    array['open_screen','draft_show_entry','search_graph','search_knowledge'], 1, true, false, 'horsegpt.com', 2),
  ('money_commerce', 'Money and commerce', 'Answer expenses and splits. High-risk money always needs confirm.', 'tools',
    array['add_expense_or_split','search_graph'], 1, true, false, 'horsegpt.com', 3),
  ('social_crm_business', 'Social CRM and business', 'Answer invites, shares, and business records.', 'fast',
    array['share_record_or_invite','search_graph'], 1, true, false, 'horsegpt.com', 1),
  ('ranch_land_haul', 'Ranch land and haul', 'Answer ranch, land, and haul route questions.', 'fast',
    array['open_screen','search_graph'], 1, true, false, 'horsegpt.com', 2),
  ('account_safety_pro', 'Account safety', 'Answer account and safety questions without lockbox PII.', 'fast',
    array['open_screen','search_graph'], 1, true, false, 'horsegpt.com', 3),
  ('admin_ops', 'Admin ops', 'Owner-only admin operations on the admin host.', 'deep',
    array['search_graph'], 1, true, true, 'admin.horsegpt.com', 1)
on conflict (slug) do nothing;

create table if not exists horsegpt.ai_tool_registry (
  id uuid primary key default gen_random_uuid(),
  tool_key text not null unique,
  app_id text not null,
  risk_tier text not null check (risk_tier in ('read', 'navigate', 'safe_write', 'high_risk_write')),
  enabled boolean not null default true,
  hot_path boolean not null default false,
  description text not null default '',
  updated_at timestamptz not null default now()
);
create index if not exists idx_ai_tool_registry_app on horsegpt.ai_tool_registry (app_id, enabled);
create index if not exists idx_ai_tool_registry_tier on horsegpt.ai_tool_registry (risk_tier, enabled);
alter table horsegpt.ai_tool_registry enable row level security;
alter table horsegpt.ai_tool_registry force row level security;
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'horsegpt' and tablename = 'ai_tool_registry' and policyname = 'ai_tool_registry_read'
  ) then
    create policy ai_tool_registry_read on horsegpt.ai_tool_registry
      for select to authenticated using ((select auth.uid()) is not null);
  end if;
end $$;
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'horsegpt' and tablename = 'ai_tool_registry' and policyname = 'ai_tool_registry_admin'
  ) then
    create policy ai_tool_registry_admin on horsegpt.ai_tool_registry
      for update to authenticated
      using (horsegpt.is_admin() and (select auth.uid()) is not null)
      with check (horsegpt.is_admin() and (select auth.uid()) is not null);
  end if;
end $$;
revoke all on horsegpt.ai_tool_registry from public, anon, authenticated;
grant select, update on horsegpt.ai_tool_registry to authenticated;
grant select on horsegpt.ai_tool_registry to service_role;

insert into horsegpt.ai_tool_registry (tool_key, app_id, risk_tier, enabled, hot_path, description) values
  ('open_screen', 'chat-ai', 'navigate', true, true, 'Open a screen'),
  ('check_horse_status', 'my-horses', 'read', true, true, 'Read horse status'),
  ('log_care_or_feed', 'horse-health', 'safe_write', true, true, 'Log care or feed'),
  ('add_reminder', 'today-reminders', 'safe_write', true, true, 'Add a reminder'),
  ('add_expense_or_split', 'money', 'high_risk_write', true, true, 'Add expense or split'),
  ('draft_show_entry', 'events-entries', 'high_risk_write', true, true, 'Draft a show entry'),
  ('share_record_or_invite', 'invites-affiliates', 'high_risk_write', true, true, 'Share a record or invite'),
  ('search_graph', 'chat-ai', 'read', true, true, 'Search the UUID graph'),
  ('search_knowledge', 'knowledge-vaults', 'read', true, false, 'Search knowledge vaults'),
  ('graph_read', 'admin-studio', 'read', true, false, 'Graph read'),
  ('graph_navigate', 'admin-studio', 'navigate', true, false, 'Graph navigate'),
  ('graph_safe_write', 'admin-studio', 'safe_write', true, false, 'Graph safe write'),
  ('graph_high_risk_write', 'admin-studio', 'high_risk_write', true, false, 'Graph high risk write')
on conflict (tool_key) do nothing;

create table if not exists horsegpt.ai_runtime_settings (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  value_int integer,
  value_text text,
  label text not null,
  updated_at timestamptz not null default now()
);
create index if not exists idx_ai_runtime_settings_key on horsegpt.ai_runtime_settings (key);
alter table horsegpt.ai_runtime_settings enable row level security;
alter table horsegpt.ai_runtime_settings force row level security;
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'horsegpt' and tablename = 'ai_runtime_settings' and policyname = 'ai_runtime_settings_read'
  ) then
    create policy ai_runtime_settings_read on horsegpt.ai_runtime_settings
      for select to authenticated using ((select auth.uid()) is not null or horsegpt.is_admin());
  end if;
end $$;
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'horsegpt' and tablename = 'ai_runtime_settings' and policyname = 'ai_runtime_settings_admin'
  ) then
    create policy ai_runtime_settings_admin on horsegpt.ai_runtime_settings
      for update to authenticated
      using (horsegpt.is_admin() and (select auth.uid()) is not null)
      with check (horsegpt.is_admin() and (select auth.uid()) is not null);
  end if;
end $$;
revoke all on horsegpt.ai_runtime_settings from public, anon, authenticated;
grant select, update on horsegpt.ai_runtime_settings to authenticated;

insert into horsegpt.ai_runtime_settings (key, value_int, value_text, label) values
  ('hot_path_budget_ms', 500, null, 'Hot path budget milliseconds'),
  ('specialist_parallel_max', 3, null, 'Max specialists in parallel'),
  ('tool_loader_app_max', 2, null, 'Max apps picked in step one'),
  ('voice_queue_max', 20, null, 'Offline voice queue cap'),
  ('backup_model_badge', null, 'Answered by backup model', 'Failover pill text'),
  ('incognito_default', 0, null, 'Incognito starts off'),
  ('chunk_size_chars', 800, null, 'Knowledge chunk size'),
  ('rrf_k', 60, null, 'Reciprocal rank fusion k'),
  ('knowledge_match_limit', 8, null, 'Knowledge hits returned'),
  ('ingest_timeout_ms', 8000, null, 'Ingestion worker timeout'),
  ('public_api_daily_cap', 100, null, 'Public API daily cap')
on conflict (key) do nothing;

create table if not exists horsegpt.agent_action_undo (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  action_id uuid,
  tool_key text not null,
  before_json jsonb not null default '{}'::jsonb,
  after_json jsonb not null default '{}'::jsonb,
  status text not null default 'done' check (status in ('done', 'undone')),
  created_at timestamptz not null default now()
);
create index if not exists idx_agent_action_undo_user on horsegpt.agent_action_undo (user_id, status);
alter table horsegpt.agent_action_undo enable row level security;
alter table horsegpt.agent_action_undo force row level security;
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'horsegpt' and tablename = 'agent_action_undo' and policyname = 'agent_action_undo_own'
  ) then
    create policy agent_action_undo_own on horsegpt.agent_action_undo
      for select to authenticated using (user_id = (select auth.uid()) or horsegpt.is_admin());
  end if;
end $$;
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'horsegpt' and tablename = 'agent_action_undo' and policyname = 'agent_action_undo_insert'
  ) then
    create policy agent_action_undo_insert on horsegpt.agent_action_undo
      for insert to authenticated with check (user_id = (select auth.uid()));
  end if;
end $$;
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'horsegpt' and tablename = 'agent_action_undo' and policyname = 'agent_action_undo_update'
  ) then
    create policy agent_action_undo_update on horsegpt.agent_action_undo
      for update to authenticated
      using (user_id = (select auth.uid()))
      with check (user_id = (select auth.uid()));
  end if;
end $$;
revoke all on horsegpt.agent_action_undo from public, anon, authenticated;
grant select, insert, update on horsegpt.agent_action_undo to authenticated;
grant select, insert, update on horsegpt.agent_action_undo to service_role;

create or replace function horsegpt.ai_tool_enabled(p_key text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select t.enabled from horsegpt.ai_tool_registry t where t.tool_key = p_key), false);
$$;

create or replace function horsegpt.ai_set_tool_enabled(p_key text, p_enabled boolean, p_reason text)
returns text language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() or (select auth.uid()) is null then
    raise exception 'Only an admin can do that' using errcode = '42501';
  end if;
  update horsegpt.ai_tool_registry set enabled = p_enabled, updated_at = now() where tool_key = p_key;
  perform horsegpt.audit_write('ai.tool', 'ai_tool_registry', p_key, null,
    jsonb_build_object('enabled', p_enabled), coalesce(p_reason, 'toggle'));
  return p_key;
end $$;

create or replace function horsegpt.ai_save_specialist(
  p_slug text, p_prompt text, p_route text, p_tools text[], p_hops integer, p_enabled boolean, p_reason text
) returns text language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() or (select auth.uid()) is null then
    raise exception 'Only an admin can do that' using errcode = '42501';
  end if;
  update horsegpt.ai_specialists
     set system_prompt = p_prompt, model_route = p_route, allowed_tool_keys = p_tools,
         max_hops = p_hops, enabled = p_enabled, updated_at = now()
   where slug = p_slug;
  perform horsegpt.audit_write('ai.specialist', 'ai_specialists', p_slug, null,
    jsonb_build_object('enabled', p_enabled), coalesce(p_reason, 'save'));
  return p_slug;
end $$;

revoke all on function horsegpt.ai_tool_enabled(text) from public, anon;
revoke all on function horsegpt.ai_set_tool_enabled(text, boolean, text) from public, anon;
revoke all on function horsegpt.ai_save_specialist(text, text, text, text[], integer, boolean, text) from public, anon;
grant execute on function horsegpt.ai_tool_enabled(text) to authenticated;
grant execute on function horsegpt.ai_set_tool_enabled(text, boolean, text) to authenticated;
grant execute on function horsegpt.ai_save_specialist(text, text, text, text[], integer, boolean, text) to authenticated;
