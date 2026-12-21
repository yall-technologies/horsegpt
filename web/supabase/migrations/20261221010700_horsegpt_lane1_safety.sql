-- Lane 1 Safety Center parent-guardian controls. Additive.
-- Undo: supabase/undo/UNDO_20261221010700_horsegpt_lane1_safety.sql

create table if not exists horsegpt.safety_guardian_controls (
  id uuid primary key default gen_random_uuid(),
  guardian_id uuid not null,
  minor_id uuid not null,
  dm_locked boolean not null default true,
  live_locked boolean not null default true,
  follow_locked boolean not null default false,
  created_at timestamptz not null default now(),
  unique (guardian_id, minor_id)
);
create index if not exists idx_safety_guardian_controls_guardian on horsegpt.safety_guardian_controls (guardian_id);
create index if not exists idx_safety_guardian_controls_minor on horsegpt.safety_guardian_controls (minor_id);
alter table horsegpt.safety_guardian_controls enable row level security;
alter table horsegpt.safety_guardian_controls force row level security;
drop policy if exists safety_guardian_controls_party on horsegpt.safety_guardian_controls;
create policy safety_guardian_controls_party on horsegpt.safety_guardian_controls
  for select to authenticated
  using (guardian_id = (select auth.uid()) or minor_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.safety_guardian_controls from public, anon, authenticated;
grant select on horsegpt.safety_guardian_controls to authenticated;

create table if not exists horsegpt.push_prompt_log (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null unique,
  prompted_at timestamptz,
  reason text check (reason in ('first_follow', 'first_reminder')),
  created_at timestamptz not null default now()
);
create index if not exists idx_push_prompt_log_member on horsegpt.push_prompt_log (member_id);
alter table horsegpt.push_prompt_log enable row level security;
alter table horsegpt.push_prompt_log force row level security;
drop policy if exists push_prompt_log_own on horsegpt.push_prompt_log;
create policy push_prompt_log_own on horsegpt.push_prompt_log
  for select to authenticated
  using (member_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.push_prompt_log from public, anon, authenticated;
grant select on horsegpt.push_prompt_log to authenticated;
