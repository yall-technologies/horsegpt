-- Day-1 setting definitions, RBAC, feature flag rollout columns, app kill switches. Additive.
-- Undo: supabase/undo/UNDO_20261221010500_horsegpt_day1_rbac.sql

alter table horsegpt.feature_flags add column if not exists rollout_pct integer not null default 100;
alter table horsegpt.feature_flags add column if not exists target_roles text[] not null default '{}';
alter table horsegpt.feature_flags add column if not exists target_plans text[] not null default '{}';
alter table horsegpt.feature_flags add column if not exists scheduled_at timestamptz;
alter table horsegpt.feature_flags add column if not exists requires_webauthn boolean not null default false;

create table if not exists horsegpt.setting_definitions (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z0-9_]{2,60}$'),
  app_id text not null,
  category text not null,
  value_type text not null check (value_type in ('boolean', 'integer', 'number', 'text', 'json', 'select')),
  bounds_json jsonb not null default '{}'::jsonb,
  unit text,
  label text not null,
  help_text text not null,
  risk_level text not null default 'low' check (risk_level in ('low', 'medium', 'high', 'kill')),
  status text not null default 'active' check (status in ('active', 'retired'))
);
create index if not exists idx_setting_definitions_status on horsegpt.setting_definitions (status);
alter table horsegpt.setting_definitions enable row level security;
alter table horsegpt.setting_definitions force row level security;
create policy setting_definitions_admin on horsegpt.setting_definitions
  for select to authenticated using (horsegpt.is_admin());
revoke all on horsegpt.setting_definitions from public, anon, authenticated;
grant select on horsegpt.setting_definitions to authenticated;

create table if not exists horsegpt.settings_snapshots (
  id uuid primary key default gen_random_uuid(),
  taken_by uuid,
  snapshot_json jsonb not null,
  reason text not null,
  status text not null default 'saved' check (status in ('saved', 'restored')),
  created_at timestamptz not null default now()
);
create index if not exists idx_settings_snapshots_status on horsegpt.settings_snapshots (status, created_at desc);
alter table horsegpt.settings_snapshots enable row level security;
alter table horsegpt.settings_snapshots force row level security;
create policy settings_snapshots_admin on horsegpt.settings_snapshots
  for select to authenticated using (horsegpt.is_admin());
revoke all on horsegpt.settings_snapshots from public, anon, authenticated;
grant select on horsegpt.settings_snapshots to authenticated;

create table if not exists horsegpt.admin_webauthn_credentials (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  credential_id text not null unique,
  public_key text not null,
  status text not null default 'active' check (status in ('active', 'revoked')),
  created_at timestamptz not null default now()
);
create index if not exists idx_admin_webauthn_user on horsegpt.admin_webauthn_credentials (user_id, status);
alter table horsegpt.admin_webauthn_credentials enable row level security;
alter table horsegpt.admin_webauthn_credentials force row level security;
create policy admin_webauthn_own on horsegpt.admin_webauthn_credentials
  for select to authenticated using (user_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.admin_webauthn_credentials from public, anon, authenticated;
grant select on horsegpt.admin_webauthn_credentials to authenticated;

create table if not exists horsegpt.roles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9_]{2,40}$'),
  label text not null,
  layer text not null check (layer in ('platform', 'workspace', 'partner')),
  status text not null default 'active' check (status in ('active', 'retired'))
);
create index if not exists idx_roles_status on horsegpt.roles (status);
alter table horsegpt.roles enable row level security;
alter table horsegpt.roles force row level security;
create policy roles_read on horsegpt.roles
  for select to authenticated using (horsegpt.is_admin() or (select auth.uid()) is not null);
revoke all on horsegpt.roles from public, anon, authenticated;
grant select on horsegpt.roles to authenticated;

create table if not exists horsegpt.role_capabilities (
  id uuid primary key default gen_random_uuid(),
  role_id uuid not null references horsegpt.roles(id),
  capability text not null check (capability ~ '^[a-z0-9_]{2,60}$'),
  allowed boolean not null default true,
  status text not null default 'active' check (status in ('active', 'retired')),
  unique (role_id, capability)
);
alter table horsegpt.role_capabilities enable row level security;
alter table horsegpt.role_capabilities force row level security;
create policy role_capabilities_read on horsegpt.role_capabilities
  for select to authenticated using (horsegpt.is_admin() or (select auth.uid()) is not null);
revoke all on horsegpt.role_capabilities from public, anon, authenticated;
grant select on horsegpt.role_capabilities to authenticated;

create table if not exists horsegpt.user_scope_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  role_id uuid not null references horsegpt.roles(id),
  scope_kind text not null check (scope_kind in ('platform', 'barn', 'business', 'event')),
  scope_id uuid,
  status text not null default 'active' check (status in ('active', 'removed')),
  created_at timestamptz not null default now()
);
create index if not exists idx_user_scope_roles_user on horsegpt.user_scope_roles (user_id, status);
alter table horsegpt.user_scope_roles enable row level security;
alter table horsegpt.user_scope_roles force row level security;
create policy user_scope_roles_own on horsegpt.user_scope_roles
  for select to authenticated using (user_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.user_scope_roles from public, anon, authenticated;
grant select on horsegpt.user_scope_roles to authenticated;

insert into horsegpt.roles (slug, label, layer) values
  ('owner', 'Owner', 'platform'),
  ('helper', 'Helper', 'platform'),
  ('trainer', 'Trainer', 'workspace'),
  ('social_manager', 'Social manager', 'workspace')
on conflict (slug) do nothing;
