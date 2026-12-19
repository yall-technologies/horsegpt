-- Messages (BarnLine) change file M14 for build package W29: AI in chats, never training (BarnLine spec v2, BL-29,
-- screen M26, pieces B-051 to B-055).
--   1. "No AI in this chat" (dm_threads.no_ai): turns off Catch me up, translation and @HorseGPT for that chat, for
--      everyone in it. In a 1:1 chat either person sets it; in a group, team or page chat a chat admin does.
--   2. Catch me up: a member turns it on for themself (member_ai_prefs.summaries_on). It starts off for each member
--      (pick B2) unless the Admin default switch messages_ai_summaries_member_default is on. dm_unread_for_summary
--      hands the unread text only to the asking member, only when allowed; the server sends it to the one AI
--      connector, shows the summary and stores nothing. Usage is logged as counts only.
--   3. dm_message_texts (translation's reader) now also refuses messages in a No AI chat.
--   4. dm_ai_ok(thread): the one check the app asks before any AI tool in a chat (Help me write works on the member's
--      own draft only, so it needs only the switch and the chat's No AI mark).
--   Training: no training view reads dm_*, call_* or member_ai_prefs (unit test keeps it so).
--   Settings messages_catch_up_min_unread (EMPTY: always offered), messages_catch_up_max_messages 200.
--   Switches messages_catch_up_on, messages_help_write_on, messages_ask_horsegpt_on, messages_ai_stickers_on,
--   messages_no_ai_on, messages_ai_summaries_member_default (off). Prompts messages.catch_up, messages.help_write,
--   messages.sticker_caption (editable in Admin, versioned).
-- Undo: undo/UNDO_20261219128000_horsegpt_messages_ai_chat.sql.
-- Touches horsegpt and horsegpt_lockbox only. Nothing in mail, fleet_ops or yalls_id.

alter table horsegpt_lockbox.dm_threads add column if not exists no_ai boolean not null default false;
alter table horsegpt_lockbox.dm_threads add column if not exists no_ai_by uuid references horsegpt_lockbox.links (link_id) on delete set null;

create table if not exists horsegpt_lockbox.member_ai_prefs (
  link_id uuid primary key references horsegpt_lockbox.links (link_id) on delete cascade,
  summaries_on boolean not null,
  updated_at timestamptz not null default now()
);
alter table horsegpt_lockbox.member_ai_prefs enable row level security;

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, nullable, label, category, unit) values
  ('messages_catch_up_min_unread', 'null'::jsonb, false, true,
   'Catch me up shows when a chat has at least this many unread messages. Empty: always offered.',
   'integer', 1, 1000, true, 'Catch me up after', 'Messages', 'messages'),
  ('messages_catch_up_max_messages', '200'::jsonb, false, true,
   'The most unread messages one Catch me up reads (newest kept).', 'integer', 10, 2000, false, 'Catch me up reads up to', 'Messages', 'messages')
on conflict (key) do nothing;
insert into horsegpt.feature_switches (key, enabled, members_can_read, note) values
  ('messages_catch_up_on', true, true, 'Messages: off hides Catch me up in every chat.'),
  ('messages_help_write_on', true, true, 'Messages: off hides Help me write in the send box.'),
  ('messages_ask_horsegpt_on', true, true, 'Messages: off stops @HorseGPT in chats.'),
  ('messages_ai_stickers_on', true, true, 'Messages: off hides Make a sticker from a photo.'),
  ('messages_no_ai_on', true, true, 'Messages: off hides the No AI in this chat choice (chats already marked keep it).'),
  ('messages_ai_summaries_member_default', false, true, 'Messages: on means members start with Catch me up turned on (pick B2). A default, not a limit.')
on conflict (key) do nothing;

insert into horsegpt.prompts (key, version, body, active, notes)
select v.key, coalesce((select max(p.version) from horsegpt.prompts p where p.key = v.key), 0) + 1, v.body, true, v.notes
from (values
  ('messages.catch_up', $p$You catch a horse person up on the messages they missed in one chat for HorseGPT.
You get the unread messages in order, each with an id, who wrote it and the words. Write two to six short points in plain words.
Keep names, horse names, numbers, dates, times and places exactly as written. Do not invent anything. Point to the message each point comes from.
Reply with JSON only: {"points": [{"text": "<point>", "id": "<message id>"}]}.$p$,
   'Messages W29: Catch me up. Runs only for the member who asks, only when they turned it on. Nothing is stored.'),
  ('messages.help_write', $p$You help a horse person with a message they are about to send, for HorseGPT.
You get their draft and what they want: fix (spelling and grammar only), shorten, friendlier, or translate (to the language named).
Keep names, horse names, numbers, dates, times and places exactly. Do not add facts. Keep their voice.
Reply with JSON only: {"text": "<the new draft>"}.$p$,
   'Messages W29: Help me write. Works on the member''s own draft; the result is a draft they edit before Send.'),
  ('messages.sticker_caption', $p$You write a short, friendly sticker caption (one to four words) for a horse person's photo sticker, for HorseGPT.
You get what the member typed about the photo. Keep it kind and plain. No names of real brands.
Reply with JSON only: {"caption": "<caption>"}.$p$,
   'Messages W29: photo sticker caption.')
) v(key, body, notes)
where not exists (select 1 from horsegpt.prompts p where p.key = v.key);

-- Whether AI tools may run in this chat for me: the chat isn't marked No AI and I can read it.
create function horsegpt.dm_ai_ok(p_thread uuid) returns boolean
  language sql stable security definer set search_path = ''
as $$
  select horsegpt.dm_thread_access(p_thread)
     and not coalesce((select t.no_ai from horsegpt_lockbox.dm_threads t where t.id = p_thread), false);
$$;
alter function horsegpt.dm_ai_ok(uuid) owner to postgres;
revoke all on function horsegpt.dm_ai_ok(uuid) from public, anon;
grant execute on function horsegpt.dm_ai_ok(uuid) to authenticated, service_role;

create function horsegpt.dm_no_ai_set(p_thread uuid, p_on boolean) returns void
  language plpgsql security definer set search_path = ''
as $$
declare v_kind text;
begin
  if not horsegpt.dm_switch_on('messages_no_ai_on') then raise exception 'HG_NOT_ALLOWED: this choice is off' using errcode = '42501'; end if;
  select t.kind into v_kind from horsegpt_lockbox.dm_threads t where t.id = p_thread;
  if v_kind is null or not horsegpt.dm_thread_access(p_thread) then raise exception 'HG_NOT_FOUND: chat not found' using errcode = '22023'; end if;
  if v_kind <> 'direct' and not horsegpt.dm_is_chat_admin(p_thread) then
    raise exception 'HG_NOT_ALLOWED: a chat admin sets this for a group' using errcode = '42501';
  end if;
  update horsegpt_lockbox.dm_threads set no_ai = p_on, no_ai_by = horsegpt_lockbox.my_link() where id = p_thread;
end $$;
alter function horsegpt.dm_no_ai_set(uuid, boolean) owner to postgres;
revoke all on function horsegpt.dm_no_ai_set(uuid, boolean) from public, anon;
grant execute on function horsegpt.dm_no_ai_set(uuid, boolean) to authenticated, service_role;

-- My Catch me up choice (the Admin default until I pick).
create function horsegpt.dm_ai_prefs() returns table (summaries_on boolean, chosen boolean)
  language sql stable security definer set search_path = ''
as $$
  select coalesce(p.summaries_on, coalesce((select f.enabled from horsegpt.feature_switches f where f.key = 'messages_ai_summaries_member_default'), false)),
         p.link_id is not null
    from (select horsegpt_lockbox.my_link() l) me
    left join horsegpt_lockbox.member_ai_prefs p on p.link_id = me.l
   where me.l is not null;
$$;
alter function horsegpt.dm_ai_prefs() owner to postgres;
revoke all on function horsegpt.dm_ai_prefs() from public, anon;
grant execute on function horsegpt.dm_ai_prefs() to authenticated, service_role;

create function horsegpt.dm_ai_prefs_set(p_summaries_on boolean) returns void
  language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link();
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  insert into horsegpt_lockbox.member_ai_prefs (link_id, summaries_on) values (v_me, p_summaries_on)
  on conflict (link_id) do update set summaries_on = excluded.summaries_on, updated_at = now();
end $$;
alter function horsegpt.dm_ai_prefs_set(boolean) owner to postgres;
revoke all on function horsegpt.dm_ai_prefs_set(boolean) from public, anon;
grant execute on function horsegpt.dm_ai_prefs_set(boolean) to authenticated, service_role;

-- The Catch me up card for me in this chat (no text): AI allowed, my choice, unread count, and whether to offer it
-- (unread at least the Admin's number; empty setting: offered whenever something is unread).
create function horsegpt.dm_catch_up_state(p_thread uuid)
  returns table (ai_ok boolean, summaries_on boolean, unread integer, offer boolean, since timestamptz)
  language sql stable security definer set search_path = ''
as $$
  with r as (
    select coalesce((select m.last_read_at from horsegpt_lockbox.dm_members m
                      where m.thread_id = p_thread and m.link_id = horsegpt_lockbox.my_link()), '-infinity'::timestamptz) at),
  n as (
    select count(*)::int c from horsegpt_lockbox.dm_messages d, r
     where d.thread_id = p_thread and horsegpt.dm_thread_access(p_thread) and d.hidden_at is null
       and d.sender_link <> horsegpt_lockbox.my_link() and d.created_at > r.at)
  select horsegpt.dm_ai_ok(p_thread), coalesce((select p.summaries_on from horsegpt.dm_ai_prefs() p), false), n.c,
         horsegpt.dm_switch_on('messages_catch_up_on') and horsegpt.dm_ai_ok(p_thread)
           and n.c >= greatest(1, coalesce((select (s.value #>> '{}')::int from horsegpt.system_settings s
                                            where s.key = 'messages_catch_up_min_unread' and jsonb_typeof(s.value) = 'number'), 1)),
         r.at
    from n, r;
$$;
alter function horsegpt.dm_catch_up_state(uuid) owner to postgres;
revoke all on function horsegpt.dm_catch_up_state(uuid) from public, anon;
grant execute on function horsegpt.dm_catch_up_state(uuid) to authenticated, service_role;

-- The unread words for Catch me up: only to the asking member, only when the switch is on, they turned it on, and
-- the chat isn't marked No AI. p_since is my read mark from when I opened the chat (opening it marks it read), never
-- earlier than what I may read anyway. Newest kept up to the Admin's number, returned oldest first.
create function horsegpt.dm_unread_for_summary(p_thread uuid, p_since timestamptz default null)
  returns table (id uuid, sender_name text, body text, created_at timestamptz)
  language plpgsql stable security definer set search_path = ''
as $$
begin
  if not horsegpt.dm_switch_on('messages_catch_up_on') or not horsegpt.dm_ai_ok(p_thread) then
    raise exception 'HG_NO_AI: AI is off in this chat' using errcode = '42501';
  end if;
  if not coalesce((select p.summaries_on from horsegpt.dm_ai_prefs() p), false) then
    raise exception 'HG_SUMMARIES_OFF: turn on Catch me up first' using errcode = '42501';
  end if;
  return query
  select x.id, x.sender_name, x.body, x.created_at from (
    select d.id, horsegpt.safe_name(horsegpt.user_of_link(d.sender_link)) sender_name, coalesce(d.body, d.transcript) body, d.created_at
      from horsegpt_lockbox.dm_messages d
     where d.thread_id = p_thread and d.hidden_at is null and d.sender_link <> horsegpt_lockbox.my_link()
       and not horsegpt.blocked_either(horsegpt.user_of_link(d.sender_link))
       and coalesce(d.body, d.transcript) is not null
       and d.created_at > coalesce(p_since, (select m.last_read_at from horsegpt_lockbox.dm_members m
                                    where m.thread_id = p_thread and m.link_id = horsegpt_lockbox.my_link()), '-infinity'::timestamptz)
     order by d.created_at desc
     limit horsegpt.setting_int('messages_catch_up_max_messages')) x
  order by x.created_at;
end $$;
alter function horsegpt.dm_unread_for_summary(uuid, timestamptz) owner to postgres;
revoke all on function horsegpt.dm_unread_for_summary(uuid, timestamptz) from public, anon;
grant execute on function horsegpt.dm_unread_for_summary(uuid, timestamptz) to authenticated, service_role;

-- Translation's reader also keeps No AI chats out.
CREATE OR REPLACE FUNCTION horsegpt.dm_message_texts(p_ids uuid[])
  returns table (id uuid, body text)
  language sql stable security definer set search_path = ''
as $$
  select d.id, coalesce(d.body, d.transcript) from horsegpt_lockbox.dm_messages d
  where d.id = any (p_ids[1:100]) and horsegpt.dm_message_ok(d.id) is not null and coalesce(d.body, d.transcript) is not null
    and horsegpt.dm_ai_ok(d.thread_id);
$$;
