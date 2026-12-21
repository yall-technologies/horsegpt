-- Lane 5: 116 Admin Studio controls, evening report, SLO, view-as. Additive.
-- Undo: supabase/undo/UNDO_20261221030600_horsegpt_lane5_admin_controls.sql

create table if not exists horsegpt.studio_controls (
  id uuid primary key default gen_random_uuid(),
  control_key text not null unique,
  group_key text not null,
  label text not null,
  enabled boolean not null default true,
  value_text text not null default 'on',
  updated_at timestamptz not null default now()
);
create index if not exists idx_studio_controls_group on horsegpt.studio_controls (group_key, enabled);
alter table horsegpt.studio_controls enable row level security;
alter table horsegpt.studio_controls force row level security;
create policy studio_controls_admin on horsegpt.studio_controls
  for select to authenticated using (horsegpt.is_admin() and (select auth.uid()) is not null);
create policy studio_controls_admin_write on horsegpt.studio_controls
  for update to authenticated
  using (horsegpt.is_admin() and (select auth.uid()) is not null)
  with check (horsegpt.is_admin() and (select auth.uid()) is not null);
revoke all on horsegpt.studio_controls from public, anon, authenticated;
grant select, update on horsegpt.studio_controls to authenticated;

insert into horsegpt.studio_controls (control_key, group_key, label, enabled, value_text) values
  ('sys_001', 'setting', 'sys 001', true, 'on'),
  ('sys_002', 'setting', 'sys 002', true, 'on'),
  ('sys_003', 'setting', 'sys 003', true, 'on'),
  ('sys_004', 'setting', 'sys 004', true, 'on'),
  ('sys_005', 'setting', 'sys 005', true, 'on'),
  ('sys_006', 'setting', 'sys 006', true, 'on'),
  ('sys_007', 'setting', 'sys 007', true, 'on'),
  ('sys_008', 'setting', 'sys 008', true, 'on'),
  ('sys_009', 'setting', 'sys 009', true, 'on'),
  ('sys_010', 'setting', 'sys 010', true, 'on'),
  ('sys_011', 'setting', 'sys 011', true, 'on'),
  ('sys_012', 'setting', 'sys 012', true, 'on'),
  ('sys_013', 'setting', 'sys 013', true, 'on'),
  ('sys_014', 'setting', 'sys 014', true, 'on'),
  ('sys_015', 'setting', 'sys 015', true, 'on'),
  ('sys_016', 'setting', 'sys 016', true, 'on'),
  ('sys_017', 'setting', 'sys 017', true, 'on'),
  ('sys_018', 'setting', 'sys 018', true, 'on'),
  ('sys_019', 'setting', 'sys 019', true, 'on'),
  ('sys_020', 'setting', 'sys 020', true, 'on'),
  ('sys_021', 'setting', 'sys 021', true, 'on'),
  ('flag_001', 'flag', 'flag 001', true, 'on'),
  ('flag_002', 'flag', 'flag 002', true, 'on'),
  ('flag_003', 'flag', 'flag 003', true, 'on'),
  ('flag_004', 'flag', 'flag 004', true, 'on'),
  ('flag_005', 'flag', 'flag 005', true, 'on'),
  ('flag_006', 'flag', 'flag 006', true, 'on'),
  ('flag_007', 'flag', 'flag 007', true, 'on'),
  ('flag_008', 'flag', 'flag 008', true, 'on'),
  ('flag_009', 'flag', 'flag 009', true, 'on'),
  ('flag_010', 'flag', 'flag 010', true, 'on'),
  ('flag_011', 'flag', 'flag 011', true, 'on'),
  ('flag_012', 'flag', 'flag 012', true, 'on'),
  ('flag_013', 'flag', 'flag 013', true, 'on'),
  ('flag_014', 'flag', 'flag 014', true, 'on'),
  ('flag_015', 'flag', 'flag 015', true, 'on'),
  ('rbac_001', 'rbac', 'rbac 001', true, 'on'),
  ('rbac_002', 'rbac', 'rbac 002', true, 'on'),
  ('rbac_003', 'rbac', 'rbac 003', true, 'on'),
  ('rbac_004', 'rbac', 'rbac 004', true, 'on'),
  ('rbac_005', 'rbac', 'rbac 005', true, 'on'),
  ('rbac_006', 'rbac', 'rbac 006', true, 'on'),
  ('rbac_007', 'rbac', 'rbac 007', true, 'on'),
  ('rbac_008', 'rbac', 'rbac 008', true, 'on'),
  ('rbac_009', 'rbac', 'rbac 009', true, 'on'),
  ('rbac_010', 'rbac', 'rbac 010', true, 'on'),
  ('report_001', 'report', 'report 001', true, 'on'),
  ('report_002', 'report', 'report 002', true, 'on'),
  ('report_003', 'report', 'report 003', true, 'on'),
  ('report_004', 'report', 'report 004', true, 'on'),
  ('report_005', 'report', 'report 005', true, 'on'),
  ('report_006', 'report', 'report 006', true, 'on'),
  ('report_007', 'report', 'report 007', true, 'on'),
  ('pipe_001', 'pipeline', 'pipe 001', true, 'on'),
  ('pipe_002', 'pipeline', 'pipe 002', true, 'on'),
  ('pipe_003', 'pipeline', 'pipe 003', true, 'on'),
  ('pipe_004', 'pipeline', 'pipe 004', true, 'on'),
  ('pipe_005', 'pipeline', 'pipe 005', true, 'on'),
  ('pipe_006', 'pipeline', 'pipe 006', true, 'on'),
  ('pipe_007', 'pipeline', 'pipe 007', true, 'on'),
  ('barn_equine', 'specialist', 'barn equine', true, 'on'),
  ('show_sport', 'specialist', 'show sport', true, 'on'),
  ('money_commerce', 'specialist', 'money commerce', true, 'on'),
  ('social_crm_business', 'specialist', 'social crm business', true, 'on'),
  ('ranch_land_haul', 'specialist', 'ranch land haul', true, 'on'),
  ('account_safety_pro', 'specialist', 'account safety pro', true, 'on'),
  ('admin_ops', 'specialist', 'admin ops', true, 'on'),
  ('open_screen', 'tool', 'open screen', true, 'on'),
  ('check_horse_status', 'tool', 'check horse status', true, 'on'),
  ('log_care_or_feed', 'tool', 'log care or feed', true, 'on'),
  ('add_reminder', 'tool', 'add reminder', true, 'on'),
  ('add_expense_or_split', 'tool', 'add expense or split', true, 'on'),
  ('draft_show_entry', 'tool', 'draft show entry', true, 'on'),
  ('share_record_or_invite', 'tool', 'share record or invite', true, 'on'),
  ('search_graph', 'tool', 'search graph', true, 'on'),
  ('search_knowledge', 'tool', 'search knowledge', true, 'on'),
  ('graph_read', 'tool', 'graph read', true, 'on'),
  ('graph_navigate', 'tool', 'graph navigate', true, 'on'),
  ('graph_safe_write', 'tool', 'graph safe write', true, 'on'),
  ('graph_high_risk_write', 'tool', 'graph high risk write', true, 'on'),
  ('path_001', 'pathway', 'path 001', true, 'on'),
  ('path_002', 'pathway', 'path 002', true, 'on'),
  ('path_003', 'pathway', 'path 003', true, 'on'),
  ('path_004', 'pathway', 'path 004', true, 'on'),
  ('path_005', 'pathway', 'path 005', true, 'on'),
  ('path_006', 'pathway', 'path 006', true, 'on'),
  ('path_007', 'pathway', 'path 007', true, 'on'),
  ('redir_001', 'redirect', 'redir 001', true, 'on'),
  ('redir_002', 'redirect', 'redir 002', true, 'on'),
  ('redir_003', 'redirect', 'redir 003', true, 'on'),
  ('redir_004', 'redirect', 'redir 004', true, 'on'),
  ('dlq_001', 'dlq', 'dlq 001', true, 'on'),
  ('dlq_002', 'dlq', 'dlq 002', true, 'on'),
  ('dlq_003', 'dlq', 'dlq 003', true, 'on'),
  ('dlq_004', 'dlq', 'dlq 004', true, 'on'),
  ('match_001', 'match', 'match 001', true, 'on'),
  ('match_002', 'match', 'match 002', true, 'on'),
  ('match_003', 'match', 'match 003', true, 'on'),
  ('match_004', 'match', 'match 004', true, 'on'),
  ('match_005', 'match', 'match 005', true, 'on'),
  ('support_001', 'support', 'support 001', true, 'on'),
  ('support_002', 'support', 'support 002', true, 'on'),
  ('support_003', 'support', 'support 003', true, 'on'),
  ('support_004', 'support', 'support 004', true, 'on'),
  ('mod_001', 'moderation', 'mod 001', true, 'on'),
  ('mod_002', 'moderation', 'mod 002', true, 'on'),
  ('mod_003', 'moderation', 'mod 003', true, 'on'),
  ('mod_004', 'moderation', 'mod 004', true, 'on'),
  ('viewas_001', 'viewas', 'viewas 001', true, 'on'),
  ('viewas_002', 'viewas', 'viewas 002', true, 'on'),
  ('viewas_003', 'viewas', 'viewas 003', true, 'on'),
  ('slo_001', 'slo', 'slo 001', true, 'on'),
  ('slo_002', 'slo', 'slo 002', true, 'on'),
  ('slo_003', 'slo', 'slo 003', true, 'on'),
  ('slo_004', 'slo', 'slo 004', true, 'on'),
  ('slo_005', 'slo', 'slo 005', true, 'on')
on conflict (control_key) do nothing;

create table if not exists horsegpt.evening_reports (
  id uuid primary key default gen_random_uuid(),
  report_day date not null unique,
  body jsonb not null default '{}'::jsonb,
  drift integer not null default 0,
  status text not null default 'ready' check (status in ('ready', 'sent')),
  created_at timestamptz not null default now()
);
create index if not exists idx_evening_reports_day on horsegpt.evening_reports (report_day, status);
alter table horsegpt.evening_reports enable row level security;
alter table horsegpt.evening_reports force row level security;
create policy evening_reports_admin on horsegpt.evening_reports
  for select to authenticated using (horsegpt.is_admin() and (select auth.uid()) is not null);
revoke all on horsegpt.evening_reports from public, anon, authenticated;
grant select on horsegpt.evening_reports to authenticated;

create table if not exists horsegpt.slo_rules (
  id uuid primary key default gen_random_uuid(),
  rule_key text not null unique,
  label text not null,
  threshold_int integer not null default 1,
  phone_alert boolean not null default true,
  enabled boolean not null default true
);
create index if not exists idx_slo_rules_enabled on horsegpt.slo_rules (enabled, rule_key);
alter table horsegpt.slo_rules enable row level security;
alter table horsegpt.slo_rules force row level security;
create policy slo_rules_admin on horsegpt.slo_rules
  for select to authenticated using (horsegpt.is_admin() and (select auth.uid()) is not null);
create policy slo_rules_admin_write on horsegpt.slo_rules
  for update to authenticated
  using (horsegpt.is_admin() and (select auth.uid()) is not null)
  with check (horsegpt.is_admin() and (select auth.uid()) is not null);
revoke all on horsegpt.slo_rules from public, anon, authenticated;
grant select, update on horsegpt.slo_rules to authenticated;

insert into horsegpt.slo_rules (rule_key, label, threshold_int) values
  ('health_db', 'Database ping', 1),
  ('health_ai', 'AI monthly cap', 1),
  ('graph_drift', 'Graph health drift', 1),
  ('dlq_open', 'Open dead letters', 1),
  ('api_error', 'Public API errors', 5)
on conflict (rule_key) do nothing;

create table if not exists horsegpt.view_as_sessions (
  id uuid primary key default gen_random_uuid(),
  admin_user_id uuid not null,
  member_user_id uuid not null,
  blurred boolean not null default true,
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now()
);
create index if not exists idx_view_as_sessions_admin on horsegpt.view_as_sessions (admin_user_id, status);
create index if not exists idx_view_as_sessions_member on horsegpt.view_as_sessions (member_user_id, status);
alter table horsegpt.view_as_sessions enable row level security;
alter table horsegpt.view_as_sessions force row level security;
create policy view_as_sessions_admin on horsegpt.view_as_sessions
  for select to authenticated using (horsegpt.is_admin() and (select auth.uid()) is not null);
revoke all on horsegpt.view_as_sessions from public, anon, authenticated;
grant select on horsegpt.view_as_sessions to authenticated;

create table if not exists horsegpt.kill_switch_stepup (
  id uuid primary key default gen_random_uuid(),
  admin_user_id uuid not null,
  control_key text not null,
  hardware_ok boolean not null default false,
  status text not null default 'pending' check (status in ('pending', 'passed', 'failed')),
  created_at timestamptz not null default now()
);
create index if not exists idx_kill_switch_stepup_admin on horsegpt.kill_switch_stepup (admin_user_id, status);
alter table horsegpt.kill_switch_stepup enable row level security;
alter table horsegpt.kill_switch_stepup force row level security;
create policy kill_switch_stepup_admin on horsegpt.kill_switch_stepup
  for select to authenticated using (horsegpt.is_admin() and (select auth.uid()) is not null);
revoke all on horsegpt.kill_switch_stepup from public, anon, authenticated;
grant select on horsegpt.kill_switch_stepup to authenticated;

create or replace function horsegpt.studio_set_control(p_key text, p_enabled boolean, p_value text, p_reason text)
returns text language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() or (select auth.uid()) is null then
    raise exception 'Only an admin can do that' using errcode = '42501';
  end if;
  update horsegpt.studio_controls
     set enabled = p_enabled, value_text = coalesce(p_value, value_text), updated_at = now()
   where control_key = p_key;
  perform horsegpt.audit_write('studio.control', 'studio_controls', p_key, null,
    jsonb_build_object('enabled', p_enabled), coalesce(p_reason, 'save'));
  return p_key;
end $$;
revoke all on function horsegpt.studio_set_control(text, boolean, text, text) from public, anon;
grant execute on function horsegpt.studio_set_control(text, boolean, text, text) to authenticated;
