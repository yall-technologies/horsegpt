-- Chat Stop button and AI cost cap.
--   horsegpt.chat_stops: one row per chat whose member pressed Stop. The answer stream on any server instance
--   checks it about once a second, aborts the model and saves the part written so far.
--   chat_stop_request(chat): the chat's owner asks to stop. chat_stop_clear(chat): a new answer starts clean.
--   chat_stop_check(chat): true while a stop is waiting.
--   svc_ai_month_cost(): this month's recorded AI cost in US dollars (server only; the monthly cap check).
-- ai_usage rows are written by the server with the service key (table already exists).
-- Undo: supabase/undo/UNDO_20261217130000_horsegpt_chat_stop_ai_cost.sql

create table horsegpt.chat_stops (
  conversation_id uuid primary key,   -- loose: horsegpt_lockbox.conversations(id)
  requested_at timestamptz not null default now()
);
alter table horsegpt.chat_stops enable row level security;
alter table horsegpt.chat_stops force row level security;
revoke all on horsegpt.chat_stops from public, anon, authenticated;
grant all on horsegpt.chat_stops to service_role;

create or replace function horsegpt.chat_stop_request(p_conversation uuid)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin
  if horsegpt_lockbox.conv_access(p_conversation) is distinct from 'owner' then
    raise exception 'Chat not found' using errcode = '42501';
  end if;
  insert into horsegpt.chat_stops (conversation_id) values (p_conversation)
  on conflict (conversation_id) do update set requested_at = now();
  return true;
end $$;

create or replace function horsegpt.chat_stop_clear(p_conversation uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if horsegpt_lockbox.conv_access(p_conversation) is null then return; end if;
  delete from horsegpt.chat_stops s where s.conversation_id = p_conversation;
end $$;

create or replace function horsegpt.chat_stop_check(p_conversation uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt_lockbox.conv_access(p_conversation) is not null
     and exists (select 1 from horsegpt.chat_stops s where s.conversation_id = p_conversation);
$$;

create or replace function horsegpt.svc_ai_month_cost()
returns numeric language sql stable security definer set search_path = '' as $$
  select coalesce(sum(u.cost_usd), 0)
  from horsegpt.ai_usage u
  where u.created_at >= date_trunc('month', now() at time zone 'utc') at time zone 'utc';
$$;

revoke all on function horsegpt.chat_stop_request(uuid), horsegpt.chat_stop_clear(uuid), horsegpt.chat_stop_check(uuid),
  horsegpt.svc_ai_month_cost() from public, anon, authenticated;
grant execute on function horsegpt.chat_stop_request(uuid), horsegpt.chat_stop_clear(uuid), horsegpt.chat_stop_check(uuid) to authenticated;
grant execute on function horsegpt.svc_ai_month_cost() to service_role;
