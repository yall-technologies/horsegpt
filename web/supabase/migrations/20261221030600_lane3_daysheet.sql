-- Lane 3 DaySheet: staff reminders, channels, proactive cards, voice logs.
-- Undo: supabase/undo/UNDO_20261221030600_lane3_daysheet.sql


create table if not exists horsegpt.daysheet_staff_reminders (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  animal_id uuid,
  title text not null,
  channel text not null check (channel in ('push', 'sms', 'email')),
  due_at timestamptz,
  status text not null default 'queued' check (status in ('queued', 'sent', 'done')),
  created_at timestamptz not null default now()
);
create index if not exists idx_daysheet_staff_reminders_owner_id on horsegpt.daysheet_staff_reminders (owner_id);
alter table horsegpt.daysheet_staff_reminders enable row level security;
alter table horsegpt.daysheet_staff_reminders force row level security;
drop policy if exists daysheet_staff_reminders_own on horsegpt.daysheet_staff_reminders;
create policy daysheet_staff_reminders_own on horsegpt.daysheet_staff_reminders
  for all to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin())
  with check (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.daysheet_staff_reminders from public, anon;
grant select, insert, update, delete on horsegpt.daysheet_staff_reminders to authenticated;



create table if not exists horsegpt.daysheet_action_cards (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  animal_id uuid,
  title text not null,
  action_key text not null,
  status text not null default 'open' check (status in ('open', 'taken', 'dismissed')),
  created_at timestamptz not null default now()
);
create index if not exists idx_daysheet_action_cards_owner_id on horsegpt.daysheet_action_cards (owner_id);
alter table horsegpt.daysheet_action_cards enable row level security;
alter table horsegpt.daysheet_action_cards force row level security;
drop policy if exists daysheet_action_cards_own on horsegpt.daysheet_action_cards;
create policy daysheet_action_cards_own on horsegpt.daysheet_action_cards
  for all to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin())
  with check (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.daysheet_action_cards from public, anon;
grant select, insert, update, delete on horsegpt.daysheet_action_cards to authenticated;



create table if not exists horsegpt.daysheet_voice_logs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  animal_id uuid,
  transcript text,
  recording boolean not null default false,
  status text not null default 'saved' check (status in ('recording', 'saved', 'failed')),
  created_at timestamptz not null default now()
);
create index if not exists idx_daysheet_voice_logs_owner_id on horsegpt.daysheet_voice_logs (owner_id);
alter table horsegpt.daysheet_voice_logs enable row level security;
alter table horsegpt.daysheet_voice_logs force row level security;
drop policy if exists daysheet_voice_logs_own on horsegpt.daysheet_voice_logs;
create policy daysheet_voice_logs_own on horsegpt.daysheet_voice_logs
  for all to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin())
  with check (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.daysheet_voice_logs from public, anon;
grant select, insert, update, delete on horsegpt.daysheet_voice_logs to authenticated;

