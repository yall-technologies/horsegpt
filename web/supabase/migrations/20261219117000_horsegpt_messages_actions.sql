-- Messages (BarnLine) change file M8: message actions (BarnLine spec v2, screen M16, DB change M8; build package W16).
--   1. dm_messages gains edited_at, reply_to_id, thread_root_id, pinned_at, pinned_by, format, expires_at, view_once,
--      viewed_at (all empty or defaulted, so every existing row is unchanged).
--   2. New lockbox tables: dm_message_edits (old text kept on every edit), dm_reactions (any emoji), dm_saved (my saved
--      messages; the spec's 'self' thread kind would need the kind check rebuilt, which is a DROP, so saved messages
--      live in their own table instead), dm_reminders, dm_scheduled, dm_mentions (filled by W17 and W18).
--   3. Functions: dm_edit (sender only; old text kept), dm_message_history (sender and admins; the linked parent reads
--      it through guardian_teen_dm_message_history), dm_react, dm_pin, dm_save, dm_saved_list, dm_pins,
--      dm_send_v2 (dm_send_ex plus reply, side thread and rich text), dm_thread_messages (one page with edited, reply
--      preview, reactions, pinned, saved and side-thread counts; or one side thread; dm_messages_ex is left as it is).
--   Settings rows: messages_edit_minutes (empty = edit any time), messages_pins_per_chat (empty = no cap).
--   Switches: messages_edit_on, messages_reactions_on, messages_pins_on, messages_saved_on, messages_rich_text_on.
-- Undo: undo/UNDO_20261219117000_horsegpt_messages_actions.sql (removes the new functions, switches and settings rows;
-- new columns and tables stay unused).
-- Touches horsegpt and horsegpt_lockbox only. Nothing in mail, fleet_ops or yalls_id.

-- 1. New columns.
alter table horsegpt_lockbox.dm_messages
  add column if not exists edited_at timestamptz,
  add column if not exists reply_to_id uuid references horsegpt_lockbox.dm_messages (id) on delete set null,
  add column if not exists thread_root_id uuid references horsegpt_lockbox.dm_messages (id) on delete set null,
  add column if not exists pinned_at timestamptz,
  add column if not exists pinned_by uuid references horsegpt_lockbox.links (link_id) on delete set null,
  add column if not exists format text not null default 'plain',
  add column if not exists expires_at timestamptz,
  add column if not exists view_once boolean not null default false,
  add column if not exists viewed_at timestamptz;
do $$ begin -- kept if an undo left it in place, so the file can be applied again
  if not exists (select 1 from pg_constraint where conname = 'dm_messages_format_check' and conrelid = 'horsegpt_lockbox.dm_messages'::regclass) then
    alter table horsegpt_lockbox.dm_messages add constraint dm_messages_format_check check (format in ('plain', 'rich'));
  end if;
end $$;
create index if not exists dm_messages_pinned on horsegpt_lockbox.dm_messages (thread_id, pinned_at) where pinned_at is not null;
create index if not exists dm_messages_thread_root on horsegpt_lockbox.dm_messages (thread_root_id) where thread_root_id is not null;

-- 2. New tables (lockbox: members reach them only through the functions below).
create table if not exists horsegpt_lockbox.dm_message_edits (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references horsegpt_lockbox.dm_messages (id) on delete cascade,
  old_body text,
  edited_at timestamptz not null default now());
create index if not exists dm_message_edits_message on horsegpt_lockbox.dm_message_edits (message_id, edited_at);

create table if not exists horsegpt_lockbox.dm_reactions (
  message_id uuid not null references horsegpt_lockbox.dm_messages (id) on delete cascade,
  link_id uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  emoji text not null check (char_length(emoji) between 1 and 32 and btrim(emoji) <> ''),
  created_at timestamptz not null default now(),
  primary key (message_id, link_id, emoji));

create table if not exists horsegpt_lockbox.dm_saved (
  link_id uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  message_id uuid not null references horsegpt_lockbox.dm_messages (id) on delete cascade,
  saved_at timestamptz not null default now(),
  primary key (link_id, message_id));

create table if not exists horsegpt_lockbox.dm_reminders (
  id uuid primary key default gen_random_uuid(),
  link_id uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  message_id uuid not null references horsegpt_lockbox.dm_messages (id) on delete cascade,
  remind_at timestamptz not null,
  done_at timestamptz,
  created_at timestamptz not null default now());
create index if not exists dm_reminders_due on horsegpt_lockbox.dm_reminders (remind_at) where done_at is null;

create table if not exists horsegpt_lockbox.dm_scheduled (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references horsegpt_lockbox.dm_threads (id) on delete cascade,
  sender_link uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  body text check (body is null or char_length(body) <= 5000),
  attachments jsonb not null default '[]'::jsonb,
  send_at timestamptz not null,
  repeat_rule text not null default 'none' check (repeat_rule in ('none', 'daily', 'weekly', 'monthly')),
  paused_reason text,
  last_sent_at timestamptz,
  created_at timestamptz not null default now());
create index if not exists dm_scheduled_due on horsegpt_lockbox.dm_scheduled (send_at) where paused_reason is null;

create table if not exists horsegpt_lockbox.dm_mentions (
  message_id uuid not null references horsegpt_lockbox.dm_messages (id) on delete cascade,
  link_id uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  kind text not null default 'person' check (kind in ('person', 'all')),
  primary key (message_id, link_id));

alter table horsegpt_lockbox.dm_message_edits enable row level security;
alter table horsegpt_lockbox.dm_reactions enable row level security;
alter table horsegpt_lockbox.dm_saved enable row level security;
alter table horsegpt_lockbox.dm_reminders enable row level security;
alter table horsegpt_lockbox.dm_scheduled enable row level security;
alter table horsegpt_lockbox.dm_mentions enable row level security;
revoke all on horsegpt_lockbox.dm_message_edits, horsegpt_lockbox.dm_reactions, horsegpt_lockbox.dm_saved,
              horsegpt_lockbox.dm_reminders, horsegpt_lockbox.dm_scheduled, horsegpt_lockbox.dm_mentions
  from public, anon, authenticated;

-- Settings and switches (Admin Studio).
insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, nullable, label, category, unit) values
  ('messages_edit_minutes', 'null'::jsonb, false, true, 'How long after sending a member can edit a message. Empty: any time.',
   'integer', 1, 100000, true, 'Edit window', 'Messages', 'minutes'),
  ('messages_pins_per_chat', 'null'::jsonb, false, true, 'Most pinned messages in one conversation. Empty: no cap.',
   'integer', 1, 10000, true, 'Pins per chat', 'Messages', 'pins')
on conflict (key) do nothing;

insert into horsegpt.feature_switches (key, enabled, members_can_read, note) values
  ('messages_edit_on', true, true, 'Messages: off hides Edit. Edited messages keep their history.'),
  ('messages_reactions_on', true, true, 'Messages: off hides reactions. Existing reactions stay readable.'),
  ('messages_pins_on', true, true, 'Messages: off hides Pin. Existing pins stay readable.'),
  ('messages_saved_on', true, true, 'Messages: off hides Save. Saved messages stay readable.'),
  ('messages_rich_text_on', true, true, 'Messages: off sends plain text only.')
on conflict (key) do nothing;

-- 3. Functions.
-- A message I can act on: in a conversation I can open, not hidden (unless mine), sender not blocked.
create function horsegpt.dm_message_ok(p_message uuid) returns uuid
  language sql stable security definer set search_path = ''
as $$
  select d.thread_id from horsegpt_lockbox.dm_messages d
  where d.id = p_message and horsegpt.dm_thread_access(d.thread_id)
    and (d.hidden_at is null or d.sender_link = horsegpt_lockbox.my_link())
    and (d.sender_link = horsegpt_lockbox.my_link() or not horsegpt.blocked_either(horsegpt.user_of_link(d.sender_link)));
$$;
alter function horsegpt.dm_message_ok(uuid) owner to postgres;
revoke all on function horsegpt.dm_message_ok(uuid) from public, anon;
grant execute on function horsegpt.dm_message_ok(uuid) to authenticated, service_role;

-- Edit: sender only, inside the Admin edit window when one is set; the old text is kept.
create function horsegpt.dm_edit(p_message uuid, p_body text) returns void
  language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link(); d record; v_body text := nullif(btrim(coalesce(p_body, '')), '');
        v_minutes int := horsegpt.setting_int('messages_edit_minutes');
begin
  select m.id, m.body, m.created_at, m.attachments, m.card, m.hidden_at, t.kind into d
  from horsegpt_lockbox.dm_messages m join horsegpt_lockbox.dm_threads t on t.id = m.thread_id
  where m.id = p_message and m.sender_link = v_me;
  if d.id is null or d.hidden_at is not null then raise exception 'Message not found' using errcode = '42501'; end if;
  if v_minutes is not null and d.created_at < now() - make_interval(mins => v_minutes) then
    raise exception 'HG_EDIT_CLOSED: messages can be edited for % minutes', v_minutes using errcode = '42501';
  end if;
  if v_body is null and jsonb_array_length(d.attachments) = 0 and d.card is null then
    raise exception 'HG_EMPTY: write something or delete the message' using errcode = '22023';
  end if;
  if v_body is not distinct from d.body then return; end if;
  insert into horsegpt_lockbox.dm_message_edits (message_id, old_body) values (d.id, d.body);
  update horsegpt_lockbox.dm_messages set body = v_body, edited_at = now() where id = d.id;
  if d.kind = 'group' and v_body is not null and char_length(v_body) <= 2000 then
    update horsegpt_lockbox.group_messages set body = v_body where id = d.id;
  end if;
end $$;
alter function horsegpt.dm_edit(uuid, text) owner to postgres;
revoke all on function horsegpt.dm_edit(uuid, text) from public, anon;
grant execute on function horsegpt.dm_edit(uuid, text) to authenticated, service_role;

-- Every earlier version: the sender and admins (report reviewers).
create function horsegpt.dm_message_history(p_message uuid)
  returns table (old_body text, edited_at timestamptz)
  language sql stable security definer set search_path = ''
as $$
  select e.old_body, e.edited_at from horsegpt_lockbox.dm_message_edits e
  join horsegpt_lockbox.dm_messages d on d.id = e.message_id
  where e.message_id = p_message and (d.sender_link = horsegpt_lockbox.my_link() or horsegpt.is_admin())
  order by e.edited_at;
$$;
alter function horsegpt.dm_message_history(uuid) owner to postgres;
revoke all on function horsegpt.dm_message_history(uuid) from public, anon;
grant execute on function horsegpt.dm_message_history(uuid) to authenticated, service_role;

-- The linked parent sees every version of a message in a conversation their teen can read.
create function horsegpt.guardian_teen_dm_message_history(p_teen uuid, p_message uuid)
  returns table (old_body text, edited_at timestamptz)
  language plpgsql security definer set search_path = ''
as $$
declare v_t uuid := horsegpt.guardian_teen_link(p_teen); v_thread uuid;
begin
  select d.thread_id into v_thread from horsegpt_lockbox.dm_messages d where d.id = p_message;
  if v_t is null or v_thread is null or not horsegpt.dm_thread_access_for(p_teen, v_thread) then
    raise exception 'HG_NOT_PARENT: only a linked parent can see this' using errcode = '42501';
  end if;
  insert into horsegpt_lockbox.guardian_views (guardian_link, minor_link, what, ref)
  values (horsegpt_lockbox.my_link(), v_t, 'dm_thread', v_thread);
  return query select e.old_body, e.edited_at from horsegpt_lockbox.dm_message_edits e
               where e.message_id = p_message order by e.edited_at;
end $$;
alter function horsegpt.guardian_teen_dm_message_history(uuid, uuid) owner to postgres;
revoke all on function horsegpt.guardian_teen_dm_message_history(uuid, uuid) from public, anon;
grant execute on function horsegpt.guardian_teen_dm_message_history(uuid, uuid) to authenticated, service_role;

-- React with any emoji; the same tap again takes it off.
create function horsegpt.dm_react(p_message uuid, p_emoji text, p_on boolean default true) returns void
  language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link(); v_emoji text := btrim(coalesce(p_emoji, ''));
begin
  if v_me is null or horsegpt.dm_message_ok(p_message) is null then
    raise exception 'Message not found' using errcode = '42501';
  end if;
  if v_emoji = '' or char_length(v_emoji) > 32 then raise exception 'HG_BAD_REACTION' using errcode = '22023'; end if;
  if p_on then
    insert into horsegpt_lockbox.dm_reactions (message_id, link_id, emoji) values (p_message, v_me, v_emoji)
    on conflict do nothing;
  else
    delete from horsegpt_lockbox.dm_reactions where message_id = p_message and link_id = v_me and emoji = v_emoji;
  end if;
end $$;
alter function horsegpt.dm_react(uuid, text, boolean) owner to postgres;
revoke all on function horsegpt.dm_react(uuid, text, boolean) from public, anon;
grant execute on function horsegpt.dm_react(uuid, text, boolean) to authenticated, service_role;

-- Pin for everyone in the conversation (page update channels: the page team only).
create function horsegpt.dm_pin(p_message uuid, p_on boolean default true) returns void
  language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link(); v_thread uuid := horsegpt.dm_message_ok(p_message); t record;
        v_cap int := horsegpt.setting_int('messages_pins_per_chat');
begin
  if v_me is null or v_thread is null then raise exception 'Message not found' using errcode = '42501'; end if;
  select th.kind, th.page_id into t from horsegpt_lockbox.dm_threads th where th.id = v_thread;
  if t.kind = 'page_channel' and not horsegpt.is_team_member(t.page_id) then
    raise exception 'HG_NOT_TEAM: only the page team pins updates' using errcode = '42501';
  end if;
  if not p_on then
    update horsegpt_lockbox.dm_messages set pinned_at = null, pinned_by = null where id = p_message;
    return;
  end if;
  if v_cap is not null and (select count(*) from horsegpt_lockbox.dm_messages d
                            where d.thread_id = v_thread and d.pinned_at is not null and d.id <> p_message) >= v_cap then
    raise exception 'HG_PIN_LIMIT: % pins in one conversation; unpin one first', v_cap using errcode = '54000';
  end if;
  update horsegpt_lockbox.dm_messages set pinned_at = coalesce(pinned_at, now()), pinned_by = coalesce(pinned_by, v_me)
   where id = p_message;
end $$;
alter function horsegpt.dm_pin(uuid, boolean) owner to postgres;
revoke all on function horsegpt.dm_pin(uuid, boolean) from public, anon;
grant execute on function horsegpt.dm_pin(uuid, boolean) to authenticated, service_role;

create function horsegpt.dm_pins(p_thread uuid)
  returns table (id uuid, sender_name text, body text, pinned_at timestamptz)
  language sql stable security definer set search_path = ''
as $$
  select d.id, horsegpt.safe_name(horsegpt.user_of_link(d.sender_link)), left(coalesce(d.body, d.transcript, ''), 160), d.pinned_at
  from horsegpt_lockbox.dm_messages d
  where d.thread_id = p_thread and d.pinned_at is not null and horsegpt.dm_message_ok(d.id) is not null
  order by d.pinned_at desc;
$$;
alter function horsegpt.dm_pins(uuid) owner to postgres;
revoke all on function horsegpt.dm_pins(uuid) from public, anon;
grant execute on function horsegpt.dm_pins(uuid) to authenticated, service_role;

-- Saved messages: mine only.
create function horsegpt.dm_save(p_message uuid, p_on boolean default true) returns void
  language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link();
begin
  if v_me is null or horsegpt.dm_message_ok(p_message) is null then
    raise exception 'Message not found' using errcode = '42501';
  end if;
  if p_on then
    insert into horsegpt_lockbox.dm_saved (link_id, message_id) values (v_me, p_message) on conflict do nothing;
  else
    delete from horsegpt_lockbox.dm_saved where link_id = v_me and message_id = p_message;
  end if;
end $$;
alter function horsegpt.dm_save(uuid, boolean) owner to postgres;
revoke all on function horsegpt.dm_save(uuid, boolean) from public, anon;
grant execute on function horsegpt.dm_save(uuid, boolean) to authenticated, service_role;

create function horsegpt.dm_saved_list(p_before timestamptz default null)
  returns table (message_id uuid, thread_id uuid, sender_name text, body text, attachments jsonb, created_at timestamptz,
                 saved_at timestamptz)
  language sql stable security definer set search_path = ''
as $$
  select d.id, d.thread_id, horsegpt.safe_name(horsegpt.user_of_link(d.sender_link)), d.body, d.attachments, d.created_at, s.saved_at
  from horsegpt_lockbox.dm_saved s join horsegpt_lockbox.dm_messages d on d.id = s.message_id
  where s.link_id = horsegpt_lockbox.my_link() and s.saved_at < coalesce(p_before, 'infinity'::timestamptz)
    and horsegpt.dm_message_ok(d.id) is not null
  order by s.saved_at desc
  limit (select horsegpt.setting_int('messages_thread_page'));
$$;
alter function horsegpt.dm_saved_list(timestamptz) owner to postgres;
revoke all on function horsegpt.dm_saved_list(timestamptz) from public, anon;
grant execute on function horsegpt.dm_saved_list(timestamptz) to authenticated, service_role;

-- Send with a reply (quoted in the conversation) or into a message's side thread, and rich text. Everything else (rules,
-- limits, repeat ids) is dm_send_ex's.
create function horsegpt.dm_send_v2(p_thread uuid, p_body text, p_attachments jsonb default '[]'::jsonb,
                                    p_card jsonb default null, p_client_id uuid default null,
                                    p_reply_to uuid default null, p_format text default 'plain',
                                    p_in_thread boolean default false) returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare v_id uuid; v_root uuid;
begin
  if coalesce(p_format, 'plain') not in ('plain', 'rich') then raise exception 'HG_BAD_FORMAT' using errcode = '22023'; end if;
  if p_reply_to is not null then
    select coalesce(d.thread_root_id, d.id) into v_root from horsegpt_lockbox.dm_messages d
    where d.id = p_reply_to and d.thread_id = p_thread and horsegpt.dm_message_ok(d.id) is not null;
    if v_root is null then raise exception 'HG_BAD_REPLY: that message is not in this conversation' using errcode = '22023'; end if;
  elsif p_in_thread then
    raise exception 'HG_BAD_REPLY: pick the message to answer in a thread' using errcode = '22023';
  end if;
  v_id := horsegpt.dm_send_ex(p_thread, p_body, p_attachments, p_card, p_client_id);
  update horsegpt_lockbox.dm_messages
     set reply_to_id = p_reply_to, format = coalesce(p_format, 'plain'),
         thread_root_id = case when coalesce(p_in_thread, false) then v_root end
   where id = v_id and sender_link = horsegpt_lockbox.my_link() and reply_to_id is null;
  return v_id;
end $$;
alter function horsegpt.dm_send_v2(uuid, text, jsonb, jsonb, uuid, uuid, text, boolean) owner to postgres;
revoke all on function horsegpt.dm_send_v2(uuid, text, jsonb, jsonb, uuid, uuid, text, boolean) from public, anon;
grant execute on function horsegpt.dm_send_v2(uuid, text, jsonb, jsonb, uuid, uuid, text, boolean) to authenticated, service_role;

-- One page of a conversation (side-thread answers stay in their thread) with everything the actions sheet needs.
-- p_root set: that message's side thread instead, oldest answers included the same way.
create function horsegpt.dm_thread_messages(p_thread uuid, p_before timestamptz default null, p_limit integer default null,
                                            p_root uuid default null)
  returns table (id uuid, sender uuid, sender_name text, mine boolean, body text, attachments jsonb, card jsonb,
                 created_at timestamptz, hidden boolean, client_id uuid, transcript text, edited boolean, format text,
                 reply_to uuid, reply_name text, reply_body text, reactions jsonb, pinned boolean, saved boolean,
                 thread_replies integer)
  language sql stable security definer set search_path = ''
as $$
  with me as (select horsegpt_lockbox.my_link() l),
  page as (
    select d.* from horsegpt_lockbox.dm_messages d, me
    where d.thread_id = p_thread and horsegpt.dm_thread_access(p_thread)
      and (d.sender_link = me.l or not horsegpt.blocked_either(horsegpt.user_of_link(d.sender_link)))
      and (d.hidden_at is null or d.sender_link = me.l)
      and d.created_at < coalesce(p_before, 'infinity'::timestamptz)
      and (case when p_root is null then d.thread_root_id is null else d.thread_root_id = p_root or d.id = p_root end)
    order by d.created_at desc
    limit (select greatest(1, least(coalesce(p_limit, s), s)) from (select horsegpt.setting_int('messages_thread_page') s) x))
  select d.id, horsegpt.user_of_link(d.sender_link), horsegpt.safe_name(horsegpt.user_of_link(d.sender_link)),
         d.sender_link = me.l, d.body, d.attachments, d.card, d.created_at, d.hidden_at is not null,
         case when d.sender_link = me.l then d.client_id end, d.transcript, d.edited_at is not null, d.format, d.reply_to_id,
         case when horsegpt.dm_message_ok(d.reply_to_id) is not null
              then horsegpt.safe_name(horsegpt.user_of_link(r.sender_link)) end,
         case when horsegpt.dm_message_ok(d.reply_to_id) is not null then left(coalesce(r.body, r.transcript, ''), 120) end,
         coalesce((select jsonb_agg(jsonb_build_object('emoji', g.emoji, 'count', g.n, 'mine', g.mine) order by g.n desc, g.emoji)
                   from (select a.emoji, count(*) n, bool_or(a.link_id = me.l) mine
                         from horsegpt_lockbox.dm_reactions a where a.message_id = d.id group by a.emoji) g), '[]'::jsonb),
         d.pinned_at is not null,
         exists (select 1 from horsegpt_lockbox.dm_saved s where s.message_id = d.id and s.link_id = me.l),
         (select count(*)::int from horsegpt_lockbox.dm_messages t
          where t.thread_root_id = d.id and t.hidden_at is null and p_root is null)
  from page d cross join me
  left join horsegpt_lockbox.dm_messages r on r.id = d.reply_to_id
  order by d.created_at desc;
$$;
alter function horsegpt.dm_thread_messages(uuid, timestamptz, integer, uuid) owner to postgres;
revoke all on function horsegpt.dm_thread_messages(uuid, timestamptz, integer, uuid) from public, anon;
grant execute on function horsegpt.dm_thread_messages(uuid, timestamptz, integer, uuid) to authenticated, service_role;
