-- "Do it for me" (AI agent mode, Dec 16): the member's AI acts in HorseGPT as the member.
-- One table: the member's own activity log of what their AI did or asked to do (with Undo / Confirm).
-- One function: agent_context() = the caller's age group and today's AI use against their plan's daily cap.
-- Actions themselves run through the app's normal tables with the member's own sign-in (row security);
-- nothing here uses the service role. Never touches fleet_ops or mail.
-- Undo: supabase/undo/UNDO_20261217120000_horsegpt_agent_actions.sql

create table horsegpt.agent_actions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  conversation_id uuid,
  action text not null check (action ~ '^[a-z_]{2,40}$'),
  risk text not null check (risk in ('auto', 'confirm')),
  status text not null check (status in ('pending', 'done', 'undone', 'cancelled', 'failed')),
  summary text not null check (char_length(summary) between 1 and 300),
  args jsonb not null default '{}'::jsonb check (jsonb_typeof(args) = 'object' and pg_column_size(args) < 20000),
  result jsonb check (result is null or (jsonb_typeof(result) = 'object' and pg_column_size(result) < 4000)),
  error text check (error is null or char_length(error) <= 300),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  undone_at timestamptz,
  -- a confirm card starts pending; an auto action is logged already decided
  check (risk = 'confirm' or status <> 'pending')
);
create index agent_actions_user_idx on horsegpt.agent_actions (user_id, created_at desc);

-- Only these moves: pending -> done/cancelled/failed, done -> undone. What was asked, by whom, never changes.
create or replace function horsegpt.agent_actions_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.user_id is distinct from old.user_id or new.action is distinct from old.action or new.risk is distinct from old.risk
     or new.args is distinct from old.args or new.created_at is distinct from old.created_at
     or new.conversation_id is distinct from old.conversation_id then
    raise exception 'HG_AGENT_LOCKED: an activity entry cannot be rewritten' using errcode = '42501';
  end if;
  if new.status is distinct from old.status and not (
       (old.status = 'pending' and new.status in ('done', 'cancelled', 'failed'))
    or (old.status = 'done' and new.status = 'undone')) then
    raise exception 'HG_AGENT_STATUS: % -> % not allowed', old.status, new.status using errcode = '22023';
  end if;
  return new;
end $$;
create trigger agent_actions_guard before update on horsegpt.agent_actions
  for each row execute function horsegpt.agent_actions_guard();

alter table horsegpt.agent_actions enable row level security;
alter table horsegpt.agent_actions force row level security;
create policy agent_actions_select on horsegpt.agent_actions for select to authenticated
  using (user_id = (select auth.uid()));
create policy agent_actions_insert on horsegpt.agent_actions for insert to authenticated
  with check (user_id = (select auth.uid()) and horsegpt.is_member());
create policy agent_actions_update on horsegpt.agent_actions for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and horsegpt.is_member());
-- no delete: the log is kept (the account's deletion removes it by cascade)
revoke all on horsegpt.agent_actions from public, anon;
grant select, insert, update on horsegpt.agent_actions to authenticated;

-- The caller's age group (under_13 from adult_on, else member_age_group) and today's AI use
-- (questions asked + agent actions saved or confirmed) against the plan's daily cap (chat_limits' numbers).
create or replace function horsegpt.agent_context()
returns table (age_group text, plan_code text, daily_limit int, used_today int)
language sql stable security definer set search_path = '' as $$
  select
    case when a.adult_on is not null and a.adult_on > current_date + interval '5 years' then 'under_13'
         else horsegpt.member_age_group(a.user_id) end,
    a.plan_code,
    coalesce(pl.daily_questions, 200),
    (select count(*)::int from horsegpt_lockbox.question_log q
      where q.link_id = horsegpt_lockbox.my_link() and q.asked_at > now() - interval '1 day')
    + (select count(*)::int from horsegpt.agent_actions x
      where x.user_id = a.user_id and x.status in ('done', 'undone') and coalesce(x.decided_at, x.created_at) > now() - interval '1 day')
  from horsegpt.accounts a left join horsegpt.plan_limits pl on pl.plan_code = a.plan_code
  where a.user_id = (select auth.uid()) and horsegpt.is_member();
$$;
revoke all on function horsegpt.agent_context() from public, anon;
grant execute on function horsegpt.agent_context() to authenticated;
revoke all on function horsegpt.agent_actions_guard() from public, anon, authenticated;
