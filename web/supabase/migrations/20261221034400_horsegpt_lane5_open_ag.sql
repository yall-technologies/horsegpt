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
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'horsegpt' and tablename = 'open_ag_tools' and policyname = 'open_ag_tools_read'
  ) then
    create policy open_ag_tools_read on horsegpt.open_ag_tools
      for select to authenticated using ((select auth.uid()) is not null);
  end if;
end $$;
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'horsegpt' and tablename = 'open_ag_tools' and policyname = 'open_ag_tools_admin'
  ) then
    create policy open_ag_tools_admin on horsegpt.open_ag_tools
      for update to authenticated
      using (horsegpt.is_admin() and (select auth.uid()) is not null)
      with check (horsegpt.is_admin() and (select auth.uid()) is not null);
  end if;
end $$;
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
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'horsegpt' and tablename = 'open_ag_circles' and policyname = 'open_ag_circles_own'
  ) then
    create policy open_ag_circles_own on horsegpt.open_ag_circles
      for select to authenticated using (owner_user_id = (select auth.uid()) or horsegpt.is_admin());
  end if;
end $$;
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
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'horsegpt' and tablename = 'open_ag_web_finds' and policyname = 'open_ag_web_finds_read'
  ) then
    create policy open_ag_web_finds_read on horsegpt.open_ag_web_finds
      for select to authenticated
      using (verified = true or owner_user_id = (select auth.uid()) or horsegpt.is_admin());
  end if;
end $$;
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
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'horsegpt' and tablename = 'answer_reward_credits' and policyname = 'answer_reward_credits_own'
  ) then
    create policy answer_reward_credits_own on horsegpt.answer_reward_credits
      for select to authenticated using (user_id = (select auth.uid()) or horsegpt.is_admin());
  end if;
end $$;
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
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'horsegpt' and tablename = 'public_api_keys' and policyname = 'public_api_keys_own'
  ) then
    create policy public_api_keys_own on horsegpt.public_api_keys
      for select to authenticated using (owner_user_id = (select auth.uid()) or horsegpt.is_admin());
  end if;
end $$;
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
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'horsegpt' and tablename = 'public_api_meter' and policyname = 'public_api_meter_own'
  ) then
    create policy public_api_meter_own on horsegpt.public_api_meter
      for select to authenticated using (owner_user_id = (select auth.uid()) or horsegpt.is_admin());
  end if;
end $$;
revoke all on horsegpt.public_api_meter from public, anon, authenticated;
grant select on horsegpt.public_api_meter to authenticated;

grant select, update on horsegpt.public_api_keys to service_role;
grant select, insert, delete on horsegpt.public_api_meter to service_role;
grant select on horsegpt.ai_runtime_settings to service_role;

create table if not exists horsegpt.public_api_conversations (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null,
  title text not null default 'API chat',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_public_api_conversations_owner on horsegpt.public_api_conversations (owner_user_id, created_at desc);
alter table horsegpt.public_api_conversations enable row level security;
alter table horsegpt.public_api_conversations force row level security;
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'horsegpt' and tablename = 'public_api_conversations' and policyname = 'public_api_conversations_own'
  ) then
    create policy public_api_conversations_own on horsegpt.public_api_conversations
      for select to authenticated using (owner_user_id = (select auth.uid()) or horsegpt.is_admin());
  end if;
end $$;
revoke all on horsegpt.public_api_conversations from public, anon, authenticated;
grant select on horsegpt.public_api_conversations to authenticated;
grant select, insert, update, delete on horsegpt.public_api_conversations to service_role;

create table if not exists horsegpt.public_api_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references horsegpt.public_api_conversations(id) on delete cascade,
  owner_user_id uuid not null,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  citations jsonb not null default '[]'::jsonb,
  actions jsonb not null default '[]'::jsonb,
  model text,
  created_at timestamptz not null default now()
);
create index if not exists idx_public_api_messages_conv on horsegpt.public_api_messages (conversation_id, created_at);
alter table horsegpt.public_api_messages enable row level security;
alter table horsegpt.public_api_messages force row level security;
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'horsegpt' and tablename = 'public_api_messages' and policyname = 'public_api_messages_own'
  ) then
    create policy public_api_messages_own on horsegpt.public_api_messages
      for select to authenticated using (owner_user_id = (select auth.uid()) or horsegpt.is_admin());
  end if;
end $$;
revoke all on horsegpt.public_api_messages from public, anon, authenticated;
grant select on horsegpt.public_api_messages to authenticated;
grant select, insert, update, delete on horsegpt.public_api_messages to service_role;

create or replace function horsegpt.api_chat_quota(p_owner uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  v_min int;
  v_day int;
  v_plan text;
  v_cap int;
  v_budget text;
  v_per_min int := horsegpt.setting_int('chat_per_minute_limit');
  v_safety int := horsegpt.setting_int('chat_daily_safety_limit');
begin
  if p_owner is null then return 'signed_out'; end if;
  if v_per_min is null or v_safety is null then return 'busy'; end if;
  select count(*) filter (where m.created_at > now() - interval '1 minute'), count(*)
    into v_min, v_day
    from horsegpt.public_api_meter m
   where m.owner_user_id = p_owner and m.created_at > now() - interval '1 day';
  if v_min > v_per_min then return 'minute'; end if;
  if v_day > v_safety then return 'day'; end if;
  v_plan := coalesce(horsegpt.plan_of(p_owner), 'free');
  if not exists (select 1 from horsegpt.admins a where a.user_id = p_owner) then
    v_cap := horsegpt.plan_daily_cap(v_plan);
    if v_cap is null or v_day > v_cap then return 'plan'; end if;
  end if;
  v_budget := horsegpt.ai_budget_state();
  if v_budget = 'busy' or (v_budget = 'free_stopped' and v_plan = 'free') then return 'busy'; end if;
  return 'ok';
end $$;

create or replace function horsegpt.api_chat_new(p_owner uuid, p_title text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if p_owner is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  insert into horsegpt.public_api_conversations (owner_user_id, title)
  values (p_owner, coalesce(nullif(btrim(p_title), ''), 'API chat'))
  returning id into v_id;
  return v_id;
end $$;

create or replace function horsegpt.api_chat_messages(p_owner uuid, p_conversation uuid)
returns table (
  id uuid, role text, content text, citations jsonb, actions jsonb, created_at timestamptz, model text, job text, status text,
  followups jsonb, attachments uuid[], data_as_of date, language text, sources_used text[], author_name text
) language sql stable security definer set search_path = '' as $$
  select m.id, m.role, m.content, m.citations, m.actions, m.created_at, m.model,
         null::text as job, 'done'::text as status, '[]'::jsonb as followups,
         '{}'::uuid[] as attachments, null::date as data_as_of, null::text as language,
         '{}'::text[] as sources_used, null::text as author_name
    from horsegpt.public_api_messages m
    join horsegpt.public_api_conversations c on c.id = m.conversation_id
   where m.conversation_id = p_conversation
     and c.owner_user_id = p_owner
   order by m.created_at asc;
$$;

create or replace function horsegpt.api_chat_add_message(
  p_owner uuid, p_conversation uuid, p_role text, p_content text,
  p_citations jsonb default '[]'::jsonb, p_actions jsonb default '[]'::jsonb, p_model text default null
) returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if not exists (
    select 1 from horsegpt.public_api_conversations c
     where c.id = p_conversation and c.owner_user_id = p_owner
  ) then
    raise exception 'Chat not found' using errcode = '42501';
  end if;
  insert into horsegpt.public_api_messages (
    conversation_id, owner_user_id, role, content, citations, actions, model
  ) values (
    p_conversation, p_owner, p_role, p_content,
    coalesce(p_citations, '[]'::jsonb), coalesce(p_actions, '[]'::jsonb), p_model
  ) returning id into v_id;
  update horsegpt.public_api_conversations set updated_at = now() where id = p_conversation;
  return v_id;
end $$;

create or replace function horsegpt.api_chat_stop_clear(p_owner uuid, p_conversation uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from horsegpt.public_api_conversations c
     where c.id = p_conversation and c.owner_user_id = p_owner
  ) then
    return;
  end if;
  delete from horsegpt.chat_stops s where s.conversation_id = p_conversation;
end $$;

create or replace function horsegpt.api_chat_stop_check(p_owner uuid, p_conversation uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from horsegpt.public_api_conversations c
     where c.id = p_conversation and c.owner_user_id = p_owner
  ) and exists (
    select 1 from horsegpt.chat_stops s where s.conversation_id = p_conversation
  );
$$;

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
