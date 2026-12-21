-- Lane 5: 116 Admin Studio controls, evening report, SLO, view-as. Additive.
-- Undo: supabase/undo/UNDO_20261221034600_horsegpt_lane5_admin_controls.sql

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
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'horsegpt' and tablename = 'studio_controls' and policyname = 'studio_controls_admin'
  ) then
    create policy studio_controls_admin on horsegpt.studio_controls
      for select to authenticated using (horsegpt.is_admin() and (select auth.uid()) is not null);
  end if;
end $$;
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'horsegpt' and tablename = 'studio_controls' and policyname = 'studio_controls_admin_write'
  ) then
    create policy studio_controls_admin_write on horsegpt.studio_controls
      for update to authenticated
      using (horsegpt.is_admin() and (select auth.uid()) is not null)
      with check (horsegpt.is_admin() and (select auth.uid()) is not null);
  end if;
end $$;
revoke all on horsegpt.studio_controls from public, anon, authenticated;
grant select, update on horsegpt.studio_controls to authenticated;

insert into horsegpt.studio_controls (control_key, group_key, label, enabled, value_text) values
  ('sys_001', 'setting', 'Site banner text', true, 'on'),
  ('sys_002', 'setting', 'Chat questions per minute', true, 'on'),
  ('sys_003', 'setting', 'Chat daily safety limit', true, 'on'),
  ('sys_004', 'setting', 'Chat max steps', true, 'on'),
  ('sys_005', 'setting', 'Chat history messages', true, 'on'),
  ('sys_006', 'setting', 'Deep answer character threshold', true, 'on'),
  ('sys_007', 'setting', 'Chat question max characters', true, 'on'),
  ('sys_008', 'setting', 'Web search max queries', true, 'on'),
  ('sys_009', 'setting', 'Web search max results', true, 'on'),
  ('sys_010', 'setting', 'AI monthly cap dollars', true, 'on'),
  ('sys_011', 'setting', 'AI default cap dollars', true, 'on'),
  ('sys_012', 'setting', 'Graph max hops', true, 'on'),
  ('sys_013', 'setting', 'Graph page size', true, 'on'),
  ('sys_014', 'setting', 'Graph health alert drift', true, 'on'),
  ('sys_015', 'setting', 'Claim invite hours', true, 'on'),
  ('sys_016', 'setting', 'Answer reward AI credits', true, 'on'),
  ('sys_017', 'setting', 'Match score cutoff', true, 'on'),
  ('sys_018', 'setting', 'Match auto link minimum', true, 'on'),
  ('sys_019', 'setting', 'Member confirm window hours', true, 'on'),
  ('sys_020', 'setting', 'Audit reason minimum', true, 'on'),
  ('sys_021', 'setting', 'Wave rollout throttle', true, 'on'),
  ('flag_001', 'flag', 'Stop AI answers', true, 'on'),
  ('flag_002', 'flag', 'Pause paid signups', true, 'on'),
  ('flag_003', 'flag', 'Free trials', true, 'on'),
  ('flag_004', 'flag', 'Promo codes', true, 'on'),
  ('flag_005', 'flag', 'Business plan', true, 'on'),
  ('flag_006', 'flag', 'Parent pays for child', true, 'on'),
  ('flag_007', 'flag', 'Support view as member', true, 'on'),
  ('flag_008', 'flag', 'Phone sign-in', true, 'on'),
  ('flag_009', 'flag', 'Tester mode', true, 'on'),
  ('flag_010', 'flag', 'Chat app switch', true, 'on'),
  ('flag_011', 'flag', 'Scraper kill switch', true, 'on'),
  ('flag_012', 'flag', 'Maintenance mode', true, 'on'),
  ('flag_013', 'flag', 'Graph layer switch', true, 'on'),
  ('flag_014', 'flag', 'Payout freeze', true, 'on'),
  ('flag_015', 'flag', 'Guard new tables', true, 'on'),
  ('rbac_001', 'rbac', 'Owner role', true, 'on'),
  ('rbac_002', 'rbac', 'Admin role', true, 'on'),
  ('rbac_003', 'rbac', 'Support role', true, 'on'),
  ('rbac_004', 'rbac', 'Moderator role', true, 'on'),
  ('rbac_005', 'rbac', 'Producer role', true, 'on'),
  ('rbac_006', 'rbac', 'Business owner role', true, 'on'),
  ('rbac_007', 'rbac', 'Trainer role', true, 'on'),
  ('rbac_008', 'rbac', 'Parent role', true, 'on'),
  ('rbac_009', 'rbac', 'Member role', true, 'on'),
  ('rbac_010', 'rbac', 'Read only staff role', true, 'on'),
  ('report_001', 'report', 'Daily evening report', true, 'on'),
  ('report_002', 'report', 'Graph health report', true, 'on'),
  ('report_003', 'report', 'AI cost report', true, 'on'),
  ('report_004', 'report', 'Support queue report', true, 'on'),
  ('report_005', 'report', 'Match review report', true, 'on'),
  ('report_006', 'report', 'Moderation report', true, 'on'),
  ('report_007', 'report', 'Public API usage report', true, 'on'),
  ('pipe_001', 'pipeline', 'Rulebook watch cadence', true, 'on'),
  ('pipe_002', 'pipeline', 'Results feed cadence', true, 'on'),
  ('pipe_003', 'pipeline', 'Directory refresh cadence', true, 'on'),
  ('pipe_004', 'pipeline', 'Ingest timeout', true, 'on'),
  ('pipe_005', 'pipeline', 'Ingest rate per minute', true, 'on'),
  ('pipe_006', 'pipeline', 'Three way match batch', true, 'on'),
  ('pipe_007', 'pipeline', 'Provenance required', true, 'on'),
  ('barn_equine', 'specialist', 'Barn and equine specialist', true, 'on'),
  ('show_sport', 'specialist', 'Show and sport specialist', true, 'on'),
  ('money_commerce', 'specialist', 'Money and commerce specialist', true, 'on'),
  ('social_crm_business', 'specialist', 'Social CRM specialist', true, 'on'),
  ('ranch_land_haul', 'specialist', 'Ranch land and haul specialist', true, 'on'),
  ('account_safety_pro', 'specialist', 'Account safety specialist', true, 'on'),
  ('admin_ops', 'specialist', 'Admin ops specialist', true, 'on'),
  ('open_screen', 'tool', 'Open screen tool', true, 'on'),
  ('check_horse_status', 'tool', 'Check horse status tool', true, 'on'),
  ('log_care_or_feed', 'tool', 'Log care or feed tool', true, 'on'),
  ('add_reminder', 'tool', 'Add reminder tool', true, 'on'),
  ('add_expense_or_split', 'tool', 'Add expense or split tool', true, 'on'),
  ('draft_show_entry', 'tool', 'Draft show entry tool', true, 'on'),
  ('share_record_or_invite', 'tool', 'Share record or invite tool', true, 'on'),
  ('search_graph', 'tool', 'Search graph tool', true, 'on'),
  ('search_knowledge', 'tool', 'Search knowledge tool', true, 'on'),
  ('graph_read', 'tool', 'Graph read tool', true, 'on'),
  ('graph_navigate', 'tool', 'Graph navigate tool', true, 'on'),
  ('graph_safe_write', 'tool', 'Graph safe write tool', true, 'on'),
  ('graph_high_risk_write', 'tool', 'Graph high risk write tool', true, 'on'),
  ('path_001', 'pathway', 'Horse ownership pathway', true, 'on'),
  ('path_002', 'pathway', 'Show entry pathway', true, 'on'),
  ('path_003', 'pathway', 'Health cert pathway', true, 'on'),
  ('path_004', 'pathway', 'Knowledge governs pathway', true, 'on'),
  ('path_005', 'pathway', 'Proactive daysheet pathway', true, 'on'),
  ('path_006', 'pathway', 'Open Ag circle pathway', true, 'on'),
  ('path_007', 'pathway', 'Ingest provenance pathway', true, 'on'),
  ('redir_001', 'redirect', 'UUID merge editor', true, 'on'),
  ('redir_002', 'redirect', 'UUID split undo', true, 'on'),
  ('redir_003', 'redirect', 'Redirect snapshot viewer', true, 'on'),
  ('redir_004', 'redirect', 'Canonical UUID resolver', true, 'on'),
  ('dlq_001', 'dlq', 'Open dead letter replay', true, 'on'),
  ('dlq_002', 'dlq', 'Dead letter dismiss', true, 'on'),
  ('dlq_003', 'dlq', 'Dead letter payload view', true, 'on'),
  ('dlq_004', 'dlq', 'Graph health dead letter', true, 'on'),
  ('match_001', 'match', 'Key conflict queue', true, 'on'),
  ('match_002', 'match', 'Seventy two hour suggestions', true, 'on'),
  ('match_003', 'match', 'Maybe same entities', true, 'on'),
  ('match_004', 'match', 'Claim match queue', true, 'on'),
  ('match_005', 'match', 'Match undo log', true, 'on'),
  ('support_001', 'support', 'Support desk inbox', true, 'on'),
  ('support_002', 'support', 'Support ticket reply', true, 'on'),
  ('support_003', 'support', 'Data request queue', true, 'on'),
  ('support_004', 'support', 'Member status desk', true, 'on'),
  ('mod_001', 'moderation', 'Minors first reports', true, 'on'),
  ('mod_002', 'moderation', 'Reported messages', true, 'on'),
  ('mod_003', 'moderation', 'Reported group items', true, 'on'),
  ('mod_004', 'moderation', 'Visibility review', true, 'on'),
  ('viewas_001', 'viewas', 'Blurred view as member', true, 'on'),
  ('viewas_002', 'viewas', 'View as session close', true, 'on'),
  ('viewas_003', 'viewas', 'Hardware key step up', true, 'on'),
  ('slo_001', 'slo', 'Database ping SLO', true, 'on'),
  ('slo_002', 'slo', 'AI monthly cap SLO', true, 'on'),
  ('slo_003', 'slo', 'Graph drift SLO', true, 'on'),
  ('slo_004', 'slo', 'Open dead letter SLO', true, 'on'),
  ('slo_005', 'slo', 'Public API error SLO', true, 'on')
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
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'horsegpt' and tablename = 'evening_reports' and policyname = 'evening_reports_admin'
  ) then
    create policy evening_reports_admin on horsegpt.evening_reports
      for select to authenticated using (horsegpt.is_admin() and (select auth.uid()) is not null);
  end if;
end $$;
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
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'horsegpt' and tablename = 'slo_rules' and policyname = 'slo_rules_admin'
  ) then
    create policy slo_rules_admin on horsegpt.slo_rules
      for select to authenticated using (horsegpt.is_admin() and (select auth.uid()) is not null);
  end if;
end $$;
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'horsegpt' and tablename = 'slo_rules' and policyname = 'slo_rules_admin_write'
  ) then
    create policy slo_rules_admin_write on horsegpt.slo_rules
      for update to authenticated
      using (horsegpt.is_admin() and (select auth.uid()) is not null)
      with check (horsegpt.is_admin() and (select auth.uid()) is not null);
  end if;
end $$;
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
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'horsegpt' and tablename = 'view_as_sessions' and policyname = 'view_as_sessions_admin'
  ) then
    create policy view_as_sessions_admin on horsegpt.view_as_sessions
      for select to authenticated using (horsegpt.is_admin() and (select auth.uid()) is not null);
  end if;
end $$;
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
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'horsegpt' and tablename = 'kill_switch_stepup' and policyname = 'kill_switch_stepup_admin'
  ) then
    create policy kill_switch_stepup_admin on horsegpt.kill_switch_stepup
      for select to authenticated using (horsegpt.is_admin() and (select auth.uid()) is not null);
  end if;
end $$;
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
