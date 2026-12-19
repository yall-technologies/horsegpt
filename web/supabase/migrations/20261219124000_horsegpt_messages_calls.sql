-- Messages (BarnLine) change file M12 for build packages W24 and W25: voice and video calls (BarnLine spec v2, screens
-- M20 and M21, DB change M12 calls).
--   1. Lockbox tables: call_sessions (one per call: conversation, kind voice / video / room, who started, answered,
--      ended, why it ended), call_participants (who joined and left; raised hand in an audio room), call_events (kinds
--      and times only: no audio, video or words are ever kept). call_recaps + call_recap_consents are made empty here
--      and used by W26 (a recap is written only when everyone on the call agreed).
--   2. call_start / call_join / call_leave / call_decline / call_state / call_active. A 1:1 call follows exactly the
--      private-message rule (dm_can_message: blocked, under-18 rule, parent's messages-off), checked at start AND at
--      join. Group and team calls and audio rooms follow the chat's own membership, like its messages.
--   3. Every call leaves one line in the chat when it ends (card kind 'call': voice or video, length, missed), so
--      "Missed call" with "Leave a voice note" shows where the talk is.
--   4. calls_ring_run (service role, run by the messages job every minute): a call nobody answered within Admin's ring
--      time ends as missed.
--   5. dm_realtime_ok also opens the private call channel call:<id> (offers, answers and network paths between
--      phones) to members of that call's conversation while the call is live. The existing live-channel policies
--      call this function, so no policy changes.
--   Settings: messages_call_ring_seconds 45, messages_call_ice_servers (direct-path helpers, public STUN to start),
--   messages_call_relay_urls (EMPTY: a relay costs money and waits for Kinnon's go, pick B5). Switches:
--   messages_calls_on, messages_video_calls_on, messages_group_calls_on, messages_audio_rooms_on,
--   messages_screen_share_on.
-- Undo: undo/UNDO_20261219124000_horsegpt_messages_calls.sql.
-- Touches horsegpt and horsegpt_lockbox only. Nothing in mail, fleet_ops or yalls_id.

create table if not exists horsegpt_lockbox.call_sessions (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references horsegpt_lockbox.dm_threads (id) on delete cascade,
  kind text not null check (kind in ('voice', 'video', 'room')),
  started_by uuid references horsegpt_lockbox.links (link_id) on delete set null,
  started_at timestamptz not null default now(),
  answered_at timestamptz,
  ended_at timestamptz,
  end_reason text check (end_reason is null or end_reason in ('ended', 'missed', 'declined', 'cancelled')));
create unique index if not exists call_sessions_one_live on horsegpt_lockbox.call_sessions (thread_id) where ended_at is null;
create table if not exists horsegpt_lockbox.call_participants (
  call_id uuid not null references horsegpt_lockbox.call_sessions (id) on delete cascade,
  link_id uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  hand_at timestamptz,
  primary key (call_id, link_id));
create table if not exists horsegpt_lockbox.call_events (
  id bigint generated always as identity primary key,
  call_id uuid not null references horsegpt_lockbox.call_sessions (id) on delete cascade,
  kind text not null check (kind in ('start', 'join', 'leave', 'decline', 'missed', 'end', 'hand', 'audio_only')),
  at timestamptz not null default now());
create table if not exists horsegpt_lockbox.call_recaps (
  call_id uuid primary key references horsegpt_lockbox.call_sessions (id) on delete cascade,
  transcript text,
  summary text,
  todos jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now());
create table if not exists horsegpt_lockbox.call_recap_consents (
  call_id uuid not null references horsegpt_lockbox.call_sessions (id) on delete cascade,
  link_id uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  agreed_at timestamptz not null default now(),
  primary key (call_id, link_id));

alter table horsegpt_lockbox.call_sessions enable row level security;
alter table horsegpt_lockbox.call_participants enable row level security;
alter table horsegpt_lockbox.call_events enable row level security;
alter table horsegpt_lockbox.call_recaps enable row level security;
alter table horsegpt_lockbox.call_recap_consents enable row level security;
revoke all on horsegpt_lockbox.call_sessions, horsegpt_lockbox.call_participants, horsegpt_lockbox.call_events,
              horsegpt_lockbox.call_recaps, horsegpt_lockbox.call_recap_consents from public, anon, authenticated;

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, nullable, label, category, unit) values
  ('messages_call_ring_seconds', '45'::jsonb, false, true, 'How long a call rings before it counts as missed.',
   'integer', 10, 300, false, 'Call ring time', 'Messages', 'seconds'),
  ('messages_call_ice_servers', '"stun:stun.l.google.com:19302"'::jsonb, false, true,
   'Direct-path helpers for calls (STUN addresses, comma separated). They carry no audio or video.',
   'text', null, null, true, 'Call path helpers', 'Messages', null),
  ('messages_call_relay_urls', 'null'::jsonb, false, true,
   'Call relay (TURN) addresses, comma separated. A relay costs money: empty until the owner says go. Its sign-in comes from the server, never from here.',
   'text', null, null, true, 'Call relay', 'Messages', null)
on conflict (key) do nothing;

insert into horsegpt.feature_switches (key, enabled, members_can_read, note) values
  ('messages_calls_on', true, true, 'Messages: off hides every Call button. Call lines already in chats stay.'),
  ('messages_video_calls_on', true, true, 'Messages: off hides video calls; voice calls stay.'),
  ('messages_group_calls_on', true, true, 'Messages: off hides calls in group and team chats.'),
  ('messages_audio_rooms_on', true, true, 'Messages: off hides open audio rooms in groups.'),
  ('messages_screen_share_on', true, true, 'Messages: off hides Share screen in calls.')
on conflict (key) do nothing;

-- An Admin switch (missing row = on: a switch only pauses).
create function horsegpt.dm_switch_on(p_key text) returns boolean
  language sql stable security definer set search_path = ''
as $$
  select coalesce((select f.enabled from horsegpt.feature_switches f where f.key = p_key), true);
$$;
alter function horsegpt.dm_switch_on(text) owner to postgres;
revoke all on function horsegpt.dm_switch_on(text) from public, anon, authenticated;

-- Whether the switches allow this kind of call in this kind of chat.
create function horsegpt.call_allowed(p_thread_kind text, p_kind text) returns boolean
  language sql stable security definer set search_path = ''
as $$
  select horsegpt.dm_switch_on('messages_calls_on')
     and (p_kind <> 'video' or horsegpt.dm_switch_on('messages_video_calls_on'))
     and (p_kind <> 'room' or (p_thread_kind in ('group', 'team') and horsegpt.dm_switch_on('messages_audio_rooms_on')))
     and (p_thread_kind = 'direct' or (p_thread_kind in ('group', 'team') and (p_kind = 'room' or horsegpt.dm_switch_on('messages_group_calls_on'))));
$$;
alter function horsegpt.call_allowed(text, text) owner to postgres;
revoke all on function horsegpt.call_allowed(text, text) from public, anon, authenticated;

-- May I be on a call in this conversation? Members only; a 1:1 call follows the private-message rule.
create function horsegpt.call_may(p_thread uuid) returns text
  language plpgsql stable security definer set search_path = ''
as $$
declare v_kind text;
begin
  select t.kind into v_kind from horsegpt_lockbox.dm_threads t where t.id = p_thread;
  if v_kind is null or not horsegpt.dm_thread_access(p_thread) then return 'not_found'; end if;
  if v_kind = 'direct' then return horsegpt.dm_can_message(horsegpt.dm_other(p_thread)); end if;
  return 'ok';
end $$;
alter function horsegpt.call_may(uuid) owner to postgres;
revoke all on function horsegpt.call_may(uuid) from public, anon, authenticated;

-- The chat line a finished call leaves (sender = who started it; no words, only kind, length and missed).
create function horsegpt.call_note(p_call uuid) returns void
  language plpgsql security definer set search_path = ''
as $$
declare c record;
begin
  select * into c from horsegpt_lockbox.call_sessions s where s.id = p_call;
  if c.id is null or c.ended_at is null or c.started_by is null then return; end if;
  insert into horsegpt_lockbox.dm_messages (thread_id, sender_link, body, attachments, card)
  values (c.thread_id, c.started_by, null, '[]'::jsonb,
          jsonb_build_object('kind', 'call', 'call', c.id, 'call_kind', c.kind, 'missed', c.answered_at is null,
                             'reason', c.end_reason,
                             'seconds', case when c.answered_at is null then 0
                                             else greatest(0, extract(epoch from c.ended_at - c.answered_at))::int end));
  update horsegpt_lockbox.dm_threads set last_message_at = now() where id = c.thread_id;
end $$;
alter function horsegpt.call_note(uuid) owner to postgres;
revoke all on function horsegpt.call_note(uuid) from public, anon, authenticated;

-- Ends a call (once) with its reason and writes its chat line.
create function horsegpt.call_finish(p_call uuid, p_reason text) returns void
  language plpgsql security definer set search_path = ''
as $$
begin
  update horsegpt_lockbox.call_sessions set ended_at = now(), end_reason = p_reason where id = p_call and ended_at is null;
  if not found then return; end if;
  update horsegpt_lockbox.call_participants set left_at = now() where call_id = p_call and left_at is null;
  insert into horsegpt_lockbox.call_events (call_id, kind) values (p_call, case when p_reason = 'missed' then 'missed' else 'end' end);
  perform horsegpt.call_note(p_call);
end $$;
alter function horsegpt.call_finish(uuid, text) owner to postgres;
revoke all on function horsegpt.call_finish(uuid, text) from public, anon, authenticated;

-- Start a call, or join the one already live in this conversation. Rings everyone else in it.
create function horsegpt.call_start(p_thread uuid, p_kind text) returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link(); v_uid uuid := (select auth.uid()); v_tkind text; v_why text; v_id uuid; r record;
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  v_why := horsegpt.call_may(p_thread);
  if v_why = 'not_found' then raise exception 'Thread not found' using errcode = '42501'; end if;
  if v_why <> 'ok' then raise exception 'HG_DM_NOT_ALLOWED: %', v_why using errcode = '42501'; end if;
  select t.kind into v_tkind from horsegpt_lockbox.dm_threads t where t.id = p_thread;
  if not horsegpt.call_allowed(v_tkind, p_kind) then raise exception 'HG_CALLS_OFF' using errcode = '42501'; end if;
  select s.id into v_id from horsegpt_lockbox.call_sessions s where s.thread_id = p_thread and s.ended_at is null;
  if v_id is not null then return horsegpt.call_join(v_id); end if;
  insert into horsegpt_lockbox.call_sessions (thread_id, kind, started_by) values (p_thread, p_kind, v_me) returning id into v_id;
  insert into horsegpt_lockbox.call_participants (call_id, link_id) values (v_id, v_me);
  insert into horsegpt_lockbox.call_events (call_id, kind) values (v_id, 'start');
  if p_kind <> 'room' then
    for r in select horsegpt.user_of_link(m.link_id) uid from horsegpt_lockbox.dm_members m
             where m.thread_id = p_thread and m.link_id <> v_me and m.state in ('accepted', 'request') loop
      if not horsegpt.blocked_either(r.uid) then
        perform horsegpt.notify(r.uid, 'messages', 'incoming_call', case when p_kind = 'video' then 'Incoming video call' else 'Incoming call' end,
                                null, '/messages/call/' || v_id, v_uid, 'thread', p_thread);
      end if;
    end loop;
  end if;
  return v_id;
end $$;

create function horsegpt.call_join(p_call uuid) returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link(); c record; v_why text;
begin
  select s.id, s.thread_id, s.ended_at into c from horsegpt_lockbox.call_sessions s where s.id = p_call;
  if v_me is null or c.id is null then raise exception 'Call not found' using errcode = '42501'; end if;
  v_why := horsegpt.call_may(c.thread_id);
  if v_why = 'not_found' then raise exception 'Call not found' using errcode = '42501'; end if;
  if v_why <> 'ok' then raise exception 'HG_DM_NOT_ALLOWED: %', v_why using errcode = '42501'; end if;
  if c.ended_at is not null then raise exception 'HG_CALL_ENDED: this call has ended' using errcode = '42501'; end if;
  insert into horsegpt_lockbox.call_participants (call_id, link_id) values (p_call, v_me)
  on conflict (call_id, link_id) do update set left_at = null, joined_at = now();
  update horsegpt_lockbox.call_sessions set answered_at = now()
   where id = p_call and answered_at is null and started_by is distinct from v_me;
  insert into horsegpt_lockbox.call_events (call_id, kind) values (p_call, 'join');
  return p_call;
end $$;
alter function horsegpt.call_join(uuid) owner to postgres;
revoke all on function horsegpt.call_join(uuid) from public, anon;
grant execute on function horsegpt.call_join(uuid) to authenticated, service_role;
alter function horsegpt.call_start(uuid, text) owner to postgres;
revoke all on function horsegpt.call_start(uuid, text) from public, anon;
grant execute on function horsegpt.call_start(uuid, text) to authenticated, service_role;

-- Leave. When the last person leaves, the call ends (missed if nobody ever answered; cancelled if the caller hung up
-- first on a 1:1).
create function horsegpt.call_leave(p_call uuid) returns void
  language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link(); c record;
begin
  select s.id, s.answered_at, s.ended_at, s.started_by into c from horsegpt_lockbox.call_sessions s where s.id = p_call;
  update horsegpt_lockbox.call_participants set left_at = now() where call_id = p_call and link_id = v_me and left_at is null;
  if not found or c.id is null then return; end if;
  insert into horsegpt_lockbox.call_events (call_id, kind) values (p_call, 'leave');
  if c.ended_at is null and not exists (select 1 from horsegpt_lockbox.call_participants p where p.call_id = p_call and p.left_at is null) then
    perform horsegpt.call_finish(p_call, case when c.answered_at is null then 'missed' else 'ended' end);
  end if;
end $$;
alter function horsegpt.call_leave(uuid) owner to postgres;
revoke all on function horsegpt.call_leave(uuid) from public, anon;
grant execute on function horsegpt.call_leave(uuid) to authenticated, service_role;

-- Decline a ringing 1:1 call (it ends for the caller too); in a group it only stops my ringing.
create function horsegpt.call_decline(p_call uuid) returns void
  language plpgsql security definer set search_path = ''
as $$
declare c record;
begin
  select s.id, s.thread_id, s.answered_at, s.ended_at, t.kind tkind into c
    from horsegpt_lockbox.call_sessions s join horsegpt_lockbox.dm_threads t on t.id = s.thread_id where s.id = p_call;
  if c.id is null or horsegpt.call_may(c.thread_id) = 'not_found' then raise exception 'Call not found' using errcode = '42501'; end if;
  insert into horsegpt_lockbox.call_events (call_id, kind) values (p_call, 'decline');
  if c.tkind = 'direct' and c.answered_at is null and c.ended_at is null then perform horsegpt.call_finish(p_call, 'declined'); end if;
end $$;
alter function horsegpt.call_decline(uuid) owner to postgres;
revoke all on function horsegpt.call_decline(uuid) from public, anon;
grant execute on function horsegpt.call_decline(uuid) to authenticated, service_role;

-- What the call screen shows: the call, who is on it (link ids name the phones on the live channel) and my place.
create function horsegpt.call_state(p_call uuid)
  returns table (id uuid, thread_id uuid, thread_kind text, kind text, started_by_me boolean, started_at timestamptz,
                 answered_at timestamptz, ended_at timestamptz, end_reason text, me uuid, people jsonb)
  language plpgsql stable security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link(); v_thread uuid;
begin
  select s.thread_id into v_thread from horsegpt_lockbox.call_sessions s where s.id = p_call;
  if v_thread is null or horsegpt.call_may(v_thread) = 'not_found' then raise exception 'Call not found' using errcode = '42501'; end if;
  return query
  select s.id, s.thread_id, t.kind, s.kind, s.started_by = v_me, s.started_at, s.answered_at, s.ended_at, s.end_reason, v_me,
         coalesce((select jsonb_agg(jsonb_build_object('link', p.link_id, 'name', horsegpt.safe_name(horsegpt.user_of_link(p.link_id)),
                                                       'me', p.link_id = v_me, 'here', p.left_at is null, 'hand', p.hand_at is not null)
                                    order by p.joined_at)
                     from horsegpt_lockbox.call_participants p where p.call_id = s.id), '[]'::jsonb)
    from horsegpt_lockbox.call_sessions s join horsegpt_lockbox.dm_threads t on t.id = s.thread_id where s.id = p_call;
end $$;
alter function horsegpt.call_state(uuid) owner to postgres;
revoke all on function horsegpt.call_state(uuid) from public, anon;
grant execute on function horsegpt.call_state(uuid) to authenticated, service_role;

-- The live call in a conversation, if any (for the Join bar).
create function horsegpt.call_active(p_thread uuid) returns table (id uuid, kind text, people integer, started_at timestamptz)
  language sql stable security definer set search_path = ''
as $$
  select s.id, s.kind, (select count(*)::int from horsegpt_lockbox.call_participants p where p.call_id = s.id and p.left_at is null), s.started_at
    from horsegpt_lockbox.call_sessions s
   where s.thread_id = p_thread and s.ended_at is null and horsegpt.dm_thread_access(p_thread);
$$;
alter function horsegpt.call_active(uuid) owner to postgres;
revoke all on function horsegpt.call_active(uuid) from public, anon;
grant execute on function horsegpt.call_active(uuid) to authenticated, service_role;

-- Raise or lower my hand in an audio room.
create function horsegpt.call_hand(p_call uuid, p_up boolean) returns void
  language plpgsql security definer set search_path = ''
as $$
begin
  update horsegpt_lockbox.call_participants set hand_at = case when p_up then now() end
   where call_id = p_call and link_id = horsegpt_lockbox.my_link() and left_at is null;
  if not found then raise exception 'Call not found' using errcode = '42501'; end if;
  if p_up then insert into horsegpt_lockbox.call_events (call_id, kind) values (p_call, 'hand'); end if;
end $$;
alter function horsegpt.call_hand(uuid, boolean) owner to postgres;
revoke all on function horsegpt.call_hand(uuid, boolean) from public, anon;
grant execute on function horsegpt.call_hand(uuid, boolean) to authenticated, service_role;

-- Calls nobody answered in time end as missed (service role only; run by the messages job).
create function horsegpt.calls_ring_run() returns integer
  language plpgsql security definer set search_path = ''
as $$
declare v_ring int := coalesce(horsegpt.setting_int('messages_call_ring_seconds'), 45); r record; n int := 0;
begin
  for r in select s.id from horsegpt_lockbox.call_sessions s
           where s.ended_at is null and s.answered_at is null and s.kind <> 'room'
             and s.started_at < now() - make_interval(secs => v_ring)
           for update skip locked loop
    perform horsegpt.call_finish(r.id, 'missed');
    n := n + 1;
  end loop;
  return n;
end $$;
alter function horsegpt.calls_ring_run() owner to postgres;
revoke all on function horsegpt.calls_ring_run() from public, anon, authenticated;
grant execute on function horsegpt.calls_ring_run() to service_role;

-- 5. The live channels: dm:<thread> as before, plus call:<id> for a live call's members.
CREATE OR REPLACE FUNCTION horsegpt.dm_realtime_ok(p_topic text) returns boolean
  language plpgsql stable security definer set search_path = ''
as $$
declare v_thread uuid;
begin
  if p_topic ~ '^dm:[0-9a-f-]{36}$' then return horsegpt.dm_thread_access(substr(p_topic, 4)::uuid); end if;
  if p_topic ~ '^call:[0-9a-f-]{36}$' then
    select s.thread_id into v_thread from horsegpt_lockbox.call_sessions s
     where s.id = substr(p_topic, 6)::uuid and s.ended_at is null;
    return v_thread is not null and horsegpt.call_may(v_thread) = 'ok';
  end if;
  return false;
exception when others then
  return false;
end $$;
