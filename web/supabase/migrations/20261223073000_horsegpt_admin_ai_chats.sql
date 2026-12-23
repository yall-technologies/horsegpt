-- PR 73: admins can read members' AI chats on /admin/ai-chats, and every chat opened is written to the audit log.
-- Member chats live in horsegpt_lockbox, which no app role can read. These two functions are the only door:
-- admins only, signed in, never for anon or the service key.
-- Undo: web/supabase/undo/UNDO_20261223073000_horsegpt_admin_ai_chats.sql

create or replace function horsegpt.admin_ai_chats(p_failed_only boolean default false, p_limit integer default 40)
returns table (id uuid, title text, created_at timestamptz, updated_at timestamptz, incognito boolean,
               failed_calls integer, total_calls integer, last_model text, last_outcome text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
    select c.id, c.title, c.created_at, c.updated_at, c.incognito or c.is_temporary,
           coalesce(u.failed, 0), coalesce(u.total, 0), u.model, u.outcome
      from horsegpt_lockbox.conversations c
      left join lateral (
        select (count(*) filter (where a.outcome = 'failed'))::integer as failed, count(*)::integer as total,
               (array_agg(a.model order by a.created_at desc))[1] as model,
               (array_agg(a.outcome order by a.created_at desc))[1] as outcome
          from horsegpt.ai_usage a where a.conversation_id = c.id
      ) u on true
     where not coalesce(p_failed_only, false) or u.failed > 0
     order by c.updated_at desc
     limit greatest(1, least(coalesce(p_limit, 40), 100));
end $$;

create or replace function horsegpt.admin_ai_chat_open(p_conversation uuid)
returns table (id uuid, conversation_id uuid, role text, content text, model text, created_at timestamptz)
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  if not exists (select 1 from horsegpt_lockbox.conversations c where c.id = p_conversation) then return; end if;
  insert into horsegpt.audit_log (actor, action, target_kind, target_id)
  values ((select auth.uid()), 'ai_chat.open', 'ai_chat', p_conversation::text);
  return query
    select m.id, m.conversation_id, m.role, m.content, m.model, m.created_at
      from horsegpt_lockbox.messages m
     where m.conversation_id = p_conversation
     order by m.created_at, m.id;
end $$;

revoke all on function horsegpt.admin_ai_chats(boolean, integer) from public, anon, service_role;
grant execute on function horsegpt.admin_ai_chats(boolean, integer) to authenticated;
revoke all on function horsegpt.admin_ai_chat_open(uuid) from public, anon, service_role;
grant execute on function horsegpt.admin_ai_chat_open(uuid) to authenticated;
