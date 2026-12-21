-- Day-1 pluggable AI, assistants, shell pins, incognito. Additive.
-- Undo: supabase/undo/UNDO_20261220180500_horsegpt_day1_ai.sql

alter table horsegpt.ai_accounts add column if not exists provider_kind text not null default 'ollama';
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'ai_accounts_provider_kind_check') then
    alter table horsegpt.ai_accounts add constraint ai_accounts_provider_kind_check
      check (provider_kind in ('ollama', 'gemini', 'openai', 'anthropic', 'openai_compatible'));
  end if;
end $$;

alter table horsegpt_lockbox.conversations add column if not exists incognito boolean not null default false;

create table if not exists horsegpt.ai_assistants (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9_]{2,40}$'),
  label text not null,
  host text not null,
  is_default boolean not null default false,
  status text not null default 'active' check (status in ('active', 'paused')),
  created_at timestamptz not null default now()
);
create index if not exists idx_ai_assistants_status on horsegpt.ai_assistants (status);
alter table horsegpt.ai_assistants enable row level security;
alter table horsegpt.ai_assistants force row level security;
create policy ai_assistants_read on horsegpt.ai_assistants
  for select to authenticated using (status = 'active' or horsegpt.is_admin());
revoke all on horsegpt.ai_assistants from public, anon, authenticated;
grant select on horsegpt.ai_assistants to authenticated;

insert into horsegpt.ai_assistants (slug, label, host, is_default) values
  ('horsegpt', 'HorseGPT', 'horsegpt.com', true),
  ('yalls_ai', 'Yalls AI', 'yalls.ai', true),
  ('ranch_cattle_ai', 'Ranch Cattle AI', 'horsegpt.com', false),
  ('business_crm_ai', 'Business CRM AI', 'horsegpt.com', false)
on conflict (slug) do nothing;

create table if not exists horsegpt.user_shell_pins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  slot smallint not null check (slot between 1 and 4),
  target_kind text not null check (target_kind in ('app', 'assistant')),
  target_key text not null,
  status text not null default 'active' check (status in ('active', 'cleared')),
  updated_at timestamptz not null default now(),
  unique (user_id, slot)
);
create index if not exists idx_user_shell_pins_user on horsegpt.user_shell_pins (user_id, status);
alter table horsegpt.user_shell_pins enable row level security;
alter table horsegpt.user_shell_pins force row level security;
create policy user_shell_pins_own on horsegpt.user_shell_pins
  for select to authenticated using (user_id = (select auth.uid()) or horsegpt.is_admin());
create policy user_shell_pins_write on horsegpt.user_shell_pins
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy user_shell_pins_update on horsegpt.user_shell_pins
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
revoke all on horsegpt.user_shell_pins from public, anon, authenticated;
grant select, insert, update on horsegpt.user_shell_pins to authenticated;

create table if not exists horsegpt.user_ai_context (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique,
  context_json jsonb not null default '{}'::jsonb,
  status text not null default 'active' check (status in ('active', 'cleared')),
  updated_at timestamptz not null default now()
);
create index if not exists idx_user_ai_context_status on horsegpt.user_ai_context (status);
alter table horsegpt.user_ai_context enable row level security;
alter table horsegpt.user_ai_context force row level security;
create policy user_ai_context_own on horsegpt.user_ai_context
  for select to authenticated using (user_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.user_ai_context from public, anon, authenticated;
grant select on horsegpt.user_ai_context to authenticated;
