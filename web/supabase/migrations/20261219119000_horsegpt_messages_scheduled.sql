-- Messages (BarnLine) change file for build package W18: reminders on a message, and scheduled and repeating
-- messages (BarnLine spec v2, screen M34). Uses M8's dm_reminders and dm_scheduled tables.
--   1. dm_scheduled.status: waiting, sent, paused (with the plain reason), cancelled.
--   2. Members: dm_schedule (send later, once or daily/weekly/monthly; furthest date is an Admin setting, empty = no
--      cap), dm_scheduled_mine, dm_schedule_cancel, dm_remind (remind me about this message in N hours), dm_reminders_mine,
--      dm_reminder_done.
--   3. One private-message rule with the sender named: dm_can_message_between(from, to) holds M2's rule word for word;
--      dm_can_message(other) now asks it for the signed-in member, so there is still one rule.
--   4. dm_send_as (service role only): a send for a named member with the same checks as dm_send_ex at send time
--      (can read the conversation, the private-message rule and blocks in 1:1 chats, daily limits, file rule). Page
--      update channels are refused here (page updates go through page_update_send).
--   5. The job (service role only, called every minute by the app's scheduled route): dm_scheduled_run sends each due
--      message once (rows are locked, so two runs never send the same one); a refusal (blocked, minor rule, left the
--      group) pauses that schedule with the plain reason. dm_reminders_run alerts each due reminder once.
--   Settings row: messages_scheduled_max_days (empty). Switches: messages_reminders_on, messages_scheduled_on.
-- Undo: undo/UNDO_20261219119000_horsegpt_messages_scheduled.sql.
-- Touches horsegpt and horsegpt_lockbox only. Nothing in mail, fleet_ops or yalls_id.

-- 1. Status.
alter table horsegpt_lockbox.dm_scheduled add column if not exists status text not null default 'waiting';
do $$ begin -- kept if an undo left it in place, so the file can be applied again
  if not exists (select 1 from pg_constraint where conname = 'dm_scheduled_status_check' and conrelid = 'horsegpt_lockbox.dm_scheduled'::regclass) then
    alter table horsegpt_lockbox.dm_scheduled add constraint dm_scheduled_status_check check (status in ('waiting', 'sent', 'paused', 'cancelled'));
  end if;
end $$;
create index if not exists dm_scheduled_waiting on horsegpt_lockbox.dm_scheduled (send_at) where status = 'waiting';

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, nullable, label, category, unit) values
  ('messages_scheduled_max_days', 'null'::jsonb, false, true, 'Furthest ahead a member can schedule a message. Empty: no cap.',
   'integer', 1, 3650, true, 'Schedule ahead', 'Messages', 'days')
on conflict (key) do nothing;

insert into horsegpt.feature_switches (key, enabled, members_can_read, note) values
  ('messages_reminders_on', true, true, 'Messages: off hides "Remind me". Reminders already set still fire.'),
  ('messages_scheduled_on', true, true, 'Messages: off hides "Send later". Messages already scheduled still go out.')
on conflict (key) do nothing;

-- 2. Members.
create function horsegpt.dm_schedule(p_thread uuid, p_body text, p_send_at timestamptz, p_repeat text default 'none')
  returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link(); v_days int := horsegpt.setting_int('messages_scheduled_max_days');
        v_body text := nullif(btrim(coalesce(p_body, '')), ''); v_id uuid;
begin
  if v_me is null or not horsegpt.dm_thread_access(p_thread) then raise exception 'Thread not found' using errcode = '42501'; end if;
  if v_body is null then raise exception 'HG_EMPTY: write the message first' using errcode = '22023'; end if;
  if coalesce(p_repeat, 'none') not in ('none', 'daily', 'weekly', 'monthly') then
    raise exception 'HG_BAD_REPEAT' using errcode = '22023';
  end if;
  if p_send_at is null or p_send_at <= now() then
    raise exception 'HG_PAST: pick a time that has not passed yet' using errcode = '22023';
  end if;
  if v_days is not null and p_send_at > now() + make_interval(days => v_days) then
    raise exception 'HG_TOO_FAR: messages can be scheduled up to % days ahead', v_days using errcode = '22023';
  end if;
  insert into horsegpt_lockbox.dm_scheduled (thread_id, sender_link, body, send_at, repeat_rule)
  values (p_thread, v_me, v_body, p_send_at, coalesce(p_repeat, 'none')) returning id into v_id;
  return v_id;
end $$;
alter function horsegpt.dm_schedule(uuid, text, timestamptz, text) owner to postgres;
revoke all on function horsegpt.dm_schedule(uuid, text, timestamptz, text) from public, anon;
grant execute on function horsegpt.dm_schedule(uuid, text, timestamptz, text) to authenticated, service_role;

create function horsegpt.dm_scheduled_mine(p_thread uuid default null)
  returns table (id uuid, thread_id uuid, body text, send_at timestamptz, repeat_rule text, status text, paused_reason text,
                 last_sent_at timestamptz)
  language sql stable security definer set search_path = ''
as $$
  select s.id, s.thread_id, s.body, s.send_at, s.repeat_rule, s.status, s.paused_reason, s.last_sent_at
  from horsegpt_lockbox.dm_scheduled s
  where s.sender_link = horsegpt_lockbox.my_link() and s.status in ('waiting', 'paused')
    and (p_thread is null or s.thread_id = p_thread)
  order by s.send_at limit 200;
$$;
alter function horsegpt.dm_scheduled_mine(uuid) owner to postgres;
revoke all on function horsegpt.dm_scheduled_mine(uuid) from public, anon;
grant execute on function horsegpt.dm_scheduled_mine(uuid) to authenticated, service_role;

create function horsegpt.dm_schedule_cancel(p_id uuid) returns void
  language plpgsql security definer set search_path = ''
as $$
begin
  update horsegpt_lockbox.dm_scheduled set status = 'cancelled'
   where id = p_id and sender_link = horsegpt_lockbox.my_link() and status in ('waiting', 'paused');
  if not found then raise exception 'Not found' using errcode = '42501'; end if;
end $$;
alter function horsegpt.dm_schedule_cancel(uuid) owner to postgres;
revoke all on function horsegpt.dm_schedule_cancel(uuid) from public, anon;
grant execute on function horsegpt.dm_schedule_cancel(uuid) to authenticated, service_role;

create function horsegpt.dm_remind(p_message uuid, p_hours integer) returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link(); v_id uuid;
begin
  if v_me is null or horsegpt.dm_message_ok(p_message) is null then raise exception 'Message not found' using errcode = '42501'; end if;
  if p_hours is null or p_hours < 1 or p_hours > 8760 then raise exception 'HG_BAD_TIME' using errcode = '22023'; end if;
  insert into horsegpt_lockbox.dm_reminders (link_id, message_id, remind_at)
  values (v_me, p_message, now() + make_interval(hours => p_hours)) returning id into v_id;
  return v_id;
end $$;
alter function horsegpt.dm_remind(uuid, integer) owner to postgres;
revoke all on function horsegpt.dm_remind(uuid, integer) from public, anon;
grant execute on function horsegpt.dm_remind(uuid, integer) to authenticated, service_role;

create function horsegpt.dm_reminders_mine()
  returns table (id uuid, message_id uuid, thread_id uuid, body text, remind_at timestamptz)
  language sql stable security definer set search_path = ''
as $$
  select r.id, r.message_id, d.thread_id, left(coalesce(d.body, d.transcript, ''), 160), r.remind_at
  from horsegpt_lockbox.dm_reminders r join horsegpt_lockbox.dm_messages d on d.id = r.message_id
  where r.link_id = horsegpt_lockbox.my_link() and r.done_at is null and horsegpt.dm_message_ok(d.id) is not null
  order by r.remind_at limit 200;
$$;
alter function horsegpt.dm_reminders_mine() owner to postgres;
revoke all on function horsegpt.dm_reminders_mine() from public, anon;
grant execute on function horsegpt.dm_reminders_mine() to authenticated, service_role;

create function horsegpt.dm_reminder_done(p_id uuid) returns void
  language plpgsql security definer set search_path = ''
as $$
begin
  update horsegpt_lockbox.dm_reminders set done_at = now()
   where id = p_id and link_id = horsegpt_lockbox.my_link() and done_at is null;
  if not found then raise exception 'Not found' using errcode = '42501'; end if;
end $$;
alter function horsegpt.dm_reminder_done(uuid) owner to postgres;
revoke all on function horsegpt.dm_reminder_done(uuid) from public, anon;
grant execute on function horsegpt.dm_reminder_done(uuid) to authenticated, service_role;

-- 3. One rule, sender named.
create function horsegpt.dm_can_message_between(p_from uuid, p_to uuid) returns text
  language sql stable security definer set search_path = ''
as $$
  select case
    when p_from is null or not horsegpt.account_active(p_from) then 'signed_out'
    when p_to = p_from then 'self'
    when not horsegpt.account_active(p_to) then 'unavailable'
    when exists (select 1 from horsegpt.blocks b where (b.blocker = p_from and b.blocked = p_to)
                                                  or (b.blocker = p_to and b.blocked = p_from)) then 'unavailable'
    when horsegpt.dm_is_minor(p_to) <> horsegpt.dm_is_minor(p_from)
         and not horsegpt.dm_is_linked_parent(p_from, p_to)
         and not horsegpt.dm_is_linked_parent(p_to, p_from)
      then 'youth_rule'
    when horsegpt.dm_messages_off(p_to) and not horsegpt.dm_is_linked_parent(p_from, p_to) then 'messages_off'
    when horsegpt.dm_messages_off(p_from) and not horsegpt.dm_is_linked_parent(p_to, p_from) then 'messages_off'
    else 'ok' end;
$$;
alter function horsegpt.dm_can_message_between(uuid, uuid) owner to postgres;
revoke all on function horsegpt.dm_can_message_between(uuid, uuid) from public, anon, authenticated;
grant execute on function horsegpt.dm_can_message_between(uuid, uuid) to service_role;

create or replace function horsegpt.dm_can_message(p_other uuid) returns text
  language sql stable security definer set search_path = ''
as $$
  select case when not horsegpt.is_member() then 'signed_out'
              else horsegpt.dm_can_message_between((select auth.uid()), p_other) end;
$$;

-- 4. Send for a named member (the scheduled job).
create function horsegpt.dm_send_as(p_user uuid, p_thread uuid, p_body text, p_attachments jsonb default '[]'::jsonb)
  returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare v_link uuid := (select l.link_id from horsegpt_lockbox.links l where l.user_id = p_user);
        v_kind text; v_other uuid; v_why text; v_limit int; v_id uuid; r record;
begin
  select t.kind into v_kind from horsegpt_lockbox.dm_threads t where t.id = p_thread;
  if v_link is null or v_kind is null or not horsegpt.dm_thread_access_for(p_user, p_thread) then
    raise exception 'You are no longer in this conversation' using errcode = '42501';
  end if;
  if v_kind = 'page_channel' then raise exception 'Page updates can''t be scheduled here' using errcode = '42501'; end if;
  if v_kind = 'direct' then
    select horsegpt.user_of_link(m.link_id) into v_other from horsegpt_lockbox.dm_members m
    where m.thread_id = p_thread and m.link_id <> v_link limit 1;
    v_why := horsegpt.dm_can_message_between(p_user, v_other);
    if v_why <> 'ok' then raise exception 'HG_DM_NOT_ALLOWED: %', v_why using errcode = '42501'; end if;
  end if;
  v_limit := horsegpt.setting_int(case when v_kind = 'direct' then 'messages_daily_send_limit' else 'messages_group_daily_send_limit' end);
  if v_limit is not null and (select count(*) from horsegpt_lockbox.dm_messages d
       join horsegpt_lockbox.dm_threads t on t.id = d.thread_id and (t.kind = 'direct') = (v_kind = 'direct')
       where d.sender_link = v_link and d.created_at > now() - interval '1 day') >= v_limit then
    raise exception 'HG_RATE_LIMIT: % messages a day', v_limit using errcode = '54000';
  end if;
  if not horsegpt.dm_attachments_ok(p_thread, p_user, p_attachments) then
    raise exception 'HG_BAD_ATTACHMENT' using errcode = '22023';
  end if;
  insert into horsegpt_lockbox.dm_members (thread_id, link_id) values (p_thread, v_link) on conflict (thread_id, link_id) do nothing;
  insert into horsegpt_lockbox.dm_messages (thread_id, sender_link, body, attachments)
  values (p_thread, v_link, nullif(btrim(coalesce(p_body, '')), ''), coalesce(p_attachments, '[]'::jsonb))
  returning id into v_id;
  update horsegpt_lockbox.dm_threads set last_message_at = now() where id = p_thread;
  for r in select horsegpt.user_of_link(m.link_id) uid, m.link_id from horsegpt_lockbox.dm_members m
           where m.thread_id = p_thread and m.link_id <> v_link and m.state = 'accepted' loop
    if horsegpt.dm_wants_alert(p_thread, r.link_id)
       and not exists (select 1 from horsegpt.blocks b where (b.blocker = r.uid and b.blocked = p_user)
                                                      or (b.blocker = p_user and b.blocked = r.uid)) then
      perform horsegpt.notify(r.uid, 'messages', case when v_kind = 'direct' then 'new_message' else 'new_group_message' end,
                              case when v_kind = 'direct' then 'New message' else 'New group message' end, null,
                              '/messages/' || p_thread, p_user, 'thread', p_thread);
    end if;
  end loop;
  return v_id;
end $$;
alter function horsegpt.dm_send_as(uuid, uuid, text, jsonb) owner to postgres;
revoke all on function horsegpt.dm_send_as(uuid, uuid, text, jsonb) from public, anon, authenticated;
grant execute on function horsegpt.dm_send_as(uuid, uuid, text, jsonb) to service_role;

-- 5. The job.
create function horsegpt.dm_scheduled_run(p_limit integer default 200)
  returns table (sent integer, paused integer)
  language plpgsql security definer set search_path = ''
as $$
declare r record; v_sent int := 0; v_paused int := 0;
begin
  for r in select s.id, s.thread_id, s.body, s.attachments, s.repeat_rule, s.send_at, l.user_id
           from horsegpt_lockbox.dm_scheduled s join horsegpt_lockbox.links l on l.link_id = s.sender_link
           where s.status = 'waiting' and s.send_at <= now()
           order by s.send_at limit greatest(1, least(coalesce(p_limit, 200), 1000))
           for update of s skip locked loop
    begin
      perform horsegpt.dm_send_as(r.user_id, r.thread_id, r.body, r.attachments);
      update horsegpt_lockbox.dm_scheduled
         set last_sent_at = now(),
             status = case when r.repeat_rule = 'none' then 'sent' else 'waiting' end,
             send_at = case r.repeat_rule when 'daily' then r.send_at + interval '1 day'
                                          when 'weekly' then r.send_at + interval '7 days'
                                          when 'monthly' then r.send_at + interval '1 month' else r.send_at end
       where id = r.id;
      v_sent := v_sent + 1;
    exception when others then
      update horsegpt_lockbox.dm_scheduled set status = 'paused', paused_reason = left(sqlerrm, 200) where id = r.id;
      v_paused := v_paused + 1;
    end;
  end loop;
  return query select v_sent, v_paused;
end $$;
alter function horsegpt.dm_scheduled_run(integer) owner to postgres;
revoke all on function horsegpt.dm_scheduled_run(integer) from public, anon, authenticated;
grant execute on function horsegpt.dm_scheduled_run(integer) to service_role;

create function horsegpt.dm_reminders_run(p_limit integer default 500) returns integer
  language plpgsql security definer set search_path = ''
as $$
declare r record; v_n int := 0;
begin
  for r in select x.id, x.message_id, d.thread_id, l.user_id
           from horsegpt_lockbox.dm_reminders x
           join horsegpt_lockbox.dm_messages d on d.id = x.message_id
           join horsegpt_lockbox.links l on l.link_id = x.link_id
           where x.done_at is null and x.remind_at <= now()
           order by x.remind_at limit greatest(1, least(coalesce(p_limit, 500), 2000))
           for update of x skip locked loop
    update horsegpt_lockbox.dm_reminders set done_at = now() where id = r.id;
    if horsegpt.dm_thread_access_for(r.user_id, r.thread_id) then
      perform horsegpt.notify(r.user_id, 'messages', 'message_reminder', 'Reminder about a message', null,
                              '/messages/' || r.thread_id || '#m-' || r.message_id, null, 'thread', r.thread_id);
      v_n := v_n + 1;
    end if;
  end loop;
  return v_n;
end $$;
alter function horsegpt.dm_reminders_run(integer) owner to postgres;
revoke all on function horsegpt.dm_reminders_run(integer) from public, anon, authenticated;
grant execute on function horsegpt.dm_reminders_run(integer) to service_role;
