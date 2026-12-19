-- Messages (BarnLine) change file M17: protection (BarnLine spec v2 BL-32, B-066 to B-070, picks B3 and B4; build
-- package W32). Each piece is the member's own choice; none is offered in a chat with a member under 18, because a
-- linked parent sees every message (his rule).
--   1. Disappearing messages: dm_threads.disappear_seconds (a timer per chat; choices from Admin, starting 24 hours,
--      7 days, 90 days). New messages get expires_at; the every-minute job removes them when the time is up, except
--      messages someone saved (Keep) or reported.
--   2. View once photo or video: the pieces live in dm_view_once (not in the message), opened once per person
--      through dm_view_once_open; every other reader sees only the words "View once photo" or "View once video".
--   3. Tighter protection (off by default): only people I follow can start writing to me (people I wrote to first
--      can answer), and my typing and online dots stay hidden.
--   4. Sealed chats for two adults: each device publishes a public key only (sealed_keys refuses a private part);
--      messages are locked on the phone and stored as a sealed box the server can't read; No AI is on; never with a
--      minor, and nobody can be added.
-- Replaces dm_can_message_between (adds 'protected'), dm_chat_prefs (tight protection hides dots), dm_ai_ok (sealed
-- chats refuse AI), dm_open (never returns a sealed chat). Same signatures.
-- Undo: undo/UNDO_20261219131000_horsegpt_messages_protection.sql (old bodies back; new tables stay unused).
-- Touches horsegpt and horsegpt_lockbox only. Nothing in mail, fleet_ops or yalls_id.

-- 1. Columns and tables.
alter table horsegpt_lockbox.dm_threads add column if not exists disappear_seconds integer
  check (disappear_seconds is null or disappear_seconds between 3600 and 315360000);
alter table horsegpt_lockbox.dm_threads add column if not exists disappear_by uuid
  references horsegpt_lockbox.links (link_id) on delete set null;
alter table horsegpt_lockbox.dm_threads add column if not exists sealed boolean not null default false;
create index if not exists dm_messages_expires on horsegpt_lockbox.dm_messages (expires_at) where expires_at is not null;

create table if not exists horsegpt_lockbox.dm_view_once (
  message_id uuid primary key references horsegpt_lockbox.dm_messages (id) on delete cascade,
  pieces jsonb not null check (jsonb_typeof(pieces) = 'array' and jsonb_array_length(pieces) between 1 and 10)
);
create table if not exists horsegpt_lockbox.dm_view_once_opens (
  message_id uuid not null references horsegpt_lockbox.dm_messages (id) on delete cascade,
  link_id uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  opened_at timestamptz not null default now(),
  primary key (message_id, link_id)
);
create table if not exists horsegpt_lockbox.member_protection (
  link_id uuid primary key references horsegpt_lockbox.links (link_id) on delete cascade,
  tight_on boolean not null default false,
  updated_at timestamptz not null default now()
);
create table if not exists horsegpt_lockbox.sealed_keys (
  id uuid primary key default gen_random_uuid(),
  link_id uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  device_label text check (device_label is null or char_length(device_label) <= 60),
  public_jwk jsonb not null check (jsonb_typeof(public_jwk) = 'object' and pg_column_size(public_jwk) <= 1000
                                   and public_jwk ->> 'kty' = 'EC' and public_jwk ->> 'crv' = 'P-256'
                                   and not (public_jwk ? 'd')),
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index if not exists sealed_keys_link on horsegpt_lockbox.sealed_keys (link_id) where revoked_at is null;
create table if not exists horsegpt_lockbox.dm_sealed_boxes (
  message_id uuid primary key references horsegpt_lockbox.dm_messages (id) on delete cascade,
  box text not null check (char_length(box) between 2 and 60000)
);
alter table horsegpt_lockbox.dm_view_once enable row level security;
alter table horsegpt_lockbox.dm_view_once_opens enable row level security;
alter table horsegpt_lockbox.member_protection enable row level security;
alter table horsegpt_lockbox.sealed_keys enable row level security;
alter table horsegpt_lockbox.dm_sealed_boxes enable row level security;

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, nullable, label, category, unit) values
  ('messages_disappear_hours', '[24, 168, 2160]'::jsonb, false, true,
   'Timer choices for disappearing messages, in hours (each 1 to 87600).',
   'json', null, null, false, 'Disappearing timer choices', 'Messages', 'hours')
on conflict (key) do nothing;
insert into horsegpt.feature_switches (key, enabled, members_can_read, note) values
  ('messages_disappearing_on', true, true, 'Messages: off hides the disappearing timer; timers already set keep running.'),
  ('messages_view_once_on', true, true, 'Messages: off hides View once in the send box (sent ones still open once).'),
  ('messages_sealed_chats_on', true, true, 'Messages: off hides Start a sealed chat (sealed chats already open stay sealed).'),
  ('messages_tight_protection_on', true, true, 'Messages: off hides Tighter protection and stops it filtering new chats.')
on conflict (key) do nothing;

-- 2. Helpers and the minor rule for these pieces.
create function horsegpt.dm_thread_has_minor(p_thread uuid) returns boolean
  language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from horsegpt_lockbox.dm_members m
                  where m.thread_id = p_thread and horsegpt.dm_is_minor(horsegpt.user_of_link(m.link_id)));
$$;
alter function horsegpt.dm_thread_has_minor(uuid) owner to postgres;
revoke all on function horsegpt.dm_thread_has_minor(uuid) from public, anon;
grant execute on function horsegpt.dm_thread_has_minor(uuid) to authenticated, service_role;

create function horsegpt.dm_message_protect() returns trigger
  language plpgsql security definer set search_path = ''
as $$
declare v_secs int; v_sealed boolean;
begin
  select t.disappear_seconds, t.sealed into v_secs, v_sealed from horsegpt_lockbox.dm_threads t where t.id = new.thread_id;
  if coalesce(v_sealed, false) and (new.body is distinct from 'Sealed message' or jsonb_array_length(coalesce(new.attachments, '[]'::jsonb)) > 0) then
    raise exception 'HG_SEALED: a sealed chat only takes locked messages' using errcode = '22023';
  end if;
  if tg_op = 'INSERT' and v_secs is not null and new.expires_at is null then
    new.expires_at := now() + make_interval(secs => v_secs);
  end if;
  return new;
end $$;
alter function horsegpt.dm_message_protect() owner to postgres;
revoke all on function horsegpt.dm_message_protect() from public, anon, authenticated;
create trigger dm_message_protect before insert or update of body, attachments on horsegpt_lockbox.dm_messages
  for each row execute function horsegpt.dm_message_protect();

create function horsegpt.dm_member_protect() returns trigger
  language plpgsql security definer set search_path = ''
as $$
declare t record;
begin
  select x.sealed, x.disappear_seconds into t from horsegpt_lockbox.dm_threads x where x.id = new.thread_id;
  if t.sealed and (select count(*) from horsegpt_lockbox.dm_members m where m.thread_id = new.thread_id) >= 2 then
    raise exception 'HG_SEALED: a sealed chat is for two people' using errcode = '42501';
  end if;
  if (t.sealed or t.disappear_seconds is not null) and horsegpt.dm_is_minor(horsegpt.user_of_link(new.link_id)) then
    raise exception 'HG_YOUTH_RULE: members under 18 can''t join a sealed or disappearing chat' using errcode = '42501';
  end if;
  return new;
end $$;
alter function horsegpt.dm_member_protect() owner to postgres;
revoke all on function horsegpt.dm_member_protect() from public, anon, authenticated;
create trigger dm_member_protect before insert on horsegpt_lockbox.dm_members
  for each row execute function horsegpt.dm_member_protect();

-- 3. Disappearing messages.
create function horsegpt.dm_protect_state(p_thread uuid)
  returns table (disappear_hours integer, sealed boolean, has_minor boolean, can_set_timer boolean, choices jsonb,
                 view_once_ok boolean)
  language sql stable security definer set search_path = ''
as $$
  select t.disappear_seconds / 3600, t.sealed, horsegpt.dm_thread_has_minor(t.id),
         horsegpt.dm_switch_on('messages_disappearing_on') and t.kind in ('direct', 'group', 'team')
           and not horsegpt.dm_thread_has_minor(t.id)
           and (t.kind = 'direct' or horsegpt.dm_is_chat_admin(t.id)),
         coalesce((select s.value from horsegpt.system_settings s where s.key = 'messages_disappear_hours'), '[]'::jsonb),
         horsegpt.dm_switch_on('messages_view_once_on') and t.kind in ('direct', 'group', 'team') and not t.sealed
           and not horsegpt.dm_thread_has_minor(t.id)
    from horsegpt_lockbox.dm_threads t
   where t.id = p_thread and horsegpt.dm_thread_access(p_thread);
$$;
alter function horsegpt.dm_protect_state(uuid) owner to postgres;
revoke all on function horsegpt.dm_protect_state(uuid) from public, anon;
grant execute on function horsegpt.dm_protect_state(uuid) to authenticated, service_role;

create function horsegpt.dm_disappear_set(p_thread uuid, p_hours integer) returns void
  language plpgsql security definer set search_path = ''
as $$
declare s record;
begin
  select * into s from horsegpt.dm_protect_state(p_thread);
  if s is null then raise exception 'HG_NOT_MEMBER' using errcode = '42501'; end if;
  if s.has_minor then raise exception 'HG_YOUTH_RULE: a linked parent sees every message in a chat with a member under 18' using errcode = '42501'; end if;
  if not s.can_set_timer then raise exception 'HG_NOT_ALLOWED: only a chat admin can set the timer here' using errcode = '42501'; end if;
  if p_hours is not null and not exists (select 1 from jsonb_array_elements(s.choices) c
                                          where jsonb_typeof(c) = 'number' and (c)::text::int = p_hours and p_hours between 1 and 87600) then
    raise exception 'HG_BAD_TIMER: pick one of the timer choices' using errcode = '22023';
  end if;
  update horsegpt_lockbox.dm_threads
     set disappear_seconds = p_hours * 3600, disappear_by = case when p_hours is null then null else horsegpt_lockbox.my_link() end
   where id = p_thread;
end $$;
alter function horsegpt.dm_disappear_set(uuid, integer) owner to postgres;
revoke all on function horsegpt.dm_disappear_set(uuid, integer) from public, anon;
grant execute on function horsegpt.dm_disappear_set(uuid, integer) to authenticated, service_role;

-- Service only: removes messages whose timer is up, except ones someone kept (saved) or reported.
create function horsegpt.dm_disappear_run() returns integer
  language plpgsql security definer set search_path = ''
as $$
declare n int;
begin
  with gone as (
    delete from horsegpt_lockbox.dm_messages d
     where d.expires_at <= now()
       and not exists (select 1 from horsegpt_lockbox.dm_saved s where s.message_id = d.id)
       and not exists (select 1 from horsegpt.reports r where r.target_kind = 'message' and r.target_id = d.id)
       and not exists (select 1 from horsegpt_lockbox.dm_locations l where l.message_id = d.id and l.kind = 'live' and l.expires_at > now())
    returning 1)
  select count(*) into n from gone;
  return n;
end $$;
alter function horsegpt.dm_disappear_run() owner to postgres;
revoke all on function horsegpt.dm_disappear_run() from public, anon, authenticated;
grant execute on function horsegpt.dm_disappear_run() to service_role;

-- 4. View once.
create function horsegpt.dm_send_view_once(p_thread uuid, p_pieces jsonb, p_client_id uuid default null) returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare s record; v_id uuid; v_video boolean;
begin
  select * into s from horsegpt.dm_protect_state(p_thread);
  if s is null then raise exception 'HG_NOT_MEMBER' using errcode = '42501'; end if;
  if s.has_minor then raise exception 'HG_YOUTH_RULE: a linked parent sees every message in a chat with a member under 18' using errcode = '42501'; end if;
  if not s.view_once_ok then raise exception 'HG_NOT_ALLOWED: View once is off here' using errcode = '42501'; end if;
  if jsonb_typeof(coalesce(p_pieces, 'null'::jsonb)) <> 'array' or jsonb_array_length(p_pieces) not between 1 and 10
     or exists (select 1 from jsonb_array_elements(p_pieces) a
                 where a ->> 'kind' not in ('photo', 'video') or not horsegpt.dm_attachment_ok(p_thread, auth.uid(), a)) then
    raise exception 'HG_BAD_ATTACHMENT: View once takes photos and videos you just added' using errcode = '22023';
  end if;
  v_video := exists (select 1 from jsonb_array_elements(p_pieces) a where a ->> 'kind' = 'video');
  v_id := horsegpt.dm_send_v2(p_thread, case when v_video then 'View once video' else 'View once photo' end,
                              '[]'::jsonb, null, p_client_id, null, 'plain', false);
  insert into horsegpt_lockbox.dm_view_once (message_id, pieces) values (v_id, p_pieces) on conflict (message_id) do nothing;
  update horsegpt_lockbox.dm_messages set view_once = true where id = v_id;
  return v_id;
end $$;
alter function horsegpt.dm_send_view_once(uuid, jsonb, uuid) owner to postgres;
revoke all on function horsegpt.dm_send_view_once(uuid, jsonb, uuid) from public, anon;
grant execute on function horsegpt.dm_send_view_once(uuid, jsonb, uuid) to authenticated, service_role;

create function horsegpt.dm_view_once_state(p_ids uuid[])
  returns table (message_id uuid, video boolean, mine boolean, opened boolean, opened_count integer)
  language sql stable security definer set search_path = ''
as $$
  select v.message_id, exists (select 1 from jsonb_array_elements(v.pieces) a where a ->> 'kind' = 'video'),
         d.sender_link = horsegpt_lockbox.my_link(),
         exists (select 1 from horsegpt_lockbox.dm_view_once_opens o where o.message_id = v.message_id and o.link_id = horsegpt_lockbox.my_link()),
         (select count(*)::int from horsegpt_lockbox.dm_view_once_opens o where o.message_id = v.message_id)
    from horsegpt_lockbox.dm_view_once v join horsegpt_lockbox.dm_messages d on d.id = v.message_id
   where v.message_id = any (p_ids[1:200]) and horsegpt.dm_message_ok(v.message_id) is not null;
$$;
alter function horsegpt.dm_view_once_state(uuid[]) owner to postgres;
revoke all on function horsegpt.dm_view_once_state(uuid[]) from public, anon;
grant execute on function horsegpt.dm_view_once_state(uuid[]) to authenticated, service_role;

create function horsegpt.dm_view_once_open(p_message uuid) returns jsonb
  language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link(); v_pieces jsonb; v_sender uuid;
begin
  if horsegpt.dm_message_ok(p_message) is null then raise exception 'HG_NOT_MEMBER' using errcode = '42501'; end if;
  select v.pieces, d.sender_link into v_pieces, v_sender
    from horsegpt_lockbox.dm_view_once v join horsegpt_lockbox.dm_messages d on d.id = v.message_id where v.message_id = p_message;
  if v_pieces is null then raise exception 'HG_NOT_FOUND' using errcode = 'P0002'; end if;
  if v_sender = v_me then raise exception 'HG_VIEW_ONCE_MINE: View once is for the people you sent it to' using errcode = '42501'; end if;
  insert into horsegpt_lockbox.dm_view_once_opens (message_id, link_id) values (p_message, v_me) on conflict do nothing;
  if not found then raise exception 'HG_VIEW_ONCE_OPENED: you already opened this' using errcode = '42501'; end if;
  update horsegpt_lockbox.dm_messages set viewed_at = now() where id = p_message and viewed_at is null;
  return v_pieces;
end $$;
alter function horsegpt.dm_view_once_open(uuid) owner to postgres;
revoke all on function horsegpt.dm_view_once_open(uuid) from public, anon;
grant execute on function horsegpt.dm_view_once_open(uuid) to authenticated, service_role;

-- 5. Tighter protection.
create function horsegpt.dm_protection_get() returns boolean
  language sql stable security definer set search_path = ''
as $$
  select coalesce((select p.tight_on from horsegpt_lockbox.member_protection p where p.link_id = horsegpt_lockbox.my_link()), false);
$$;
alter function horsegpt.dm_protection_get() owner to postgres;
revoke all on function horsegpt.dm_protection_get() from public, anon;
grant execute on function horsegpt.dm_protection_get() to authenticated, service_role;

create function horsegpt.dm_protection_set(p_on boolean) returns void
  language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link();
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.dm_switch_on('messages_tight_protection_on') then raise exception 'HG_OFF' using errcode = '42501'; end if;
  insert into horsegpt_lockbox.member_protection (link_id, tight_on) values (v_me, coalesce(p_on, false))
  on conflict (link_id) do update set tight_on = excluded.tight_on, updated_at = now();
end $$;
alter function horsegpt.dm_protection_set(boolean) owner to postgres;
revoke all on function horsegpt.dm_protection_set(boolean) from public, anon;
grant execute on function horsegpt.dm_protection_set(boolean) to authenticated, service_role;

create function horsegpt.dm_tight_refuses(p_from uuid, p_to uuid) returns boolean
  language sql stable security definer set search_path = ''
as $$
  select horsegpt.dm_switch_on('messages_tight_protection_on')
     and exists (select 1 from horsegpt_lockbox.member_protection p join horsegpt_lockbox.links l on l.link_id = p.link_id
                  where l.user_id = p_to and p.tight_on)
     and not horsegpt.follows_member(p_to, p_from)
     and not horsegpt.dm_is_linked_parent(p_from, p_to)
     and not exists (select 1 from horsegpt_lockbox.links lt
                       join horsegpt_lockbox.dm_messages d on d.sender_link = lt.link_id
                       join horsegpt_lockbox.dm_members o on o.thread_id = d.thread_id
                       join horsegpt_lockbox.links lf on lf.link_id = o.link_id and lf.user_id = p_from
                      where lt.user_id = p_to);
$$;
alter function horsegpt.dm_tight_refuses(uuid, uuid) owner to postgres;
revoke all on function horsegpt.dm_tight_refuses(uuid, uuid) from public, anon;
grant execute on function horsegpt.dm_tight_refuses(uuid, uuid) to authenticated, service_role;

CREATE OR REPLACE FUNCTION horsegpt.dm_can_message_between(p_from uuid, p_to uuid) returns text
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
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
    when horsegpt.dm_tight_refuses(p_from, p_to) then 'protected'
    else 'ok' end;
$$;

CREATE OR REPLACE FUNCTION horsegpt.dm_chat_prefs()
  returns table (show_typing boolean, show_online boolean)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  select coalesce(p.show_typing, (select f.enabled from horsegpt.feature_switches f where f.key = 'messages_typing_default_on'), true)
           and not horsegpt.dm_protection_get(),
         coalesce(p.show_online, (select f.enabled from horsegpt.feature_switches f where f.key = 'messages_presence_default_on'), true)
           and not horsegpt.dm_protection_get()
  from (select 1) x left join horsegpt_lockbox.member_chat_prefs p on p.link_id = horsegpt_lockbox.my_link();
$$;

-- 6. Sealed chats (two adults; keys stay on their devices).
create function horsegpt.sealed_key_add(p_jwk jsonb, p_label text default null) returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link(); v_id uuid;
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_jwk ? 'd' then raise exception 'HG_PRIVATE_KEY: only the public part leaves your device' using errcode = '22023'; end if;
  select k.id into v_id from horsegpt_lockbox.sealed_keys k
   where k.link_id = v_me and k.revoked_at is null and k.public_jwk = p_jwk;
  if v_id is null then
    insert into horsegpt_lockbox.sealed_keys (link_id, device_label, public_jwk)
    values (v_me, nullif(btrim(coalesce(p_label, '')), ''), p_jwk) returning id into v_id;
  end if;
  return v_id;
end $$;
alter function horsegpt.sealed_key_add(jsonb, text) owner to postgres;
revoke all on function horsegpt.sealed_key_add(jsonb, text) from public, anon;
grant execute on function horsegpt.sealed_key_add(jsonb, text) to authenticated, service_role;

create function horsegpt.sealed_key_revoke(p_id uuid) returns void
  language sql security definer set search_path = ''
as $$
  update horsegpt_lockbox.sealed_keys set revoked_at = now()
   where id = p_id and link_id = horsegpt_lockbox.my_link() and revoked_at is null;
$$;
alter function horsegpt.sealed_key_revoke(uuid) owner to postgres;
revoke all on function horsegpt.sealed_key_revoke(uuid) from public, anon;
grant execute on function horsegpt.sealed_key_revoke(uuid) to authenticated, service_role;

create function horsegpt.sealed_keys_mine()
  returns table (id uuid, device_label text, created_at timestamptz)
  language sql stable security definer set search_path = ''
as $$
  select k.id, k.device_label, k.created_at from horsegpt_lockbox.sealed_keys k
   where k.link_id = horsegpt_lockbox.my_link() and k.revoked_at is null order by k.created_at;
$$;
alter function horsegpt.sealed_keys_mine() owner to postgres;
revoke all on function horsegpt.sealed_keys_mine() from public, anon;
grant execute on function horsegpt.sealed_keys_mine() to authenticated, service_role;

create function horsegpt.dm_sealed_open(p_user uuid) returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link(); v_other uuid; v_t uuid; v_why text;
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.dm_switch_on('messages_sealed_chats_on') then raise exception 'HG_OFF' using errcode = '42501'; end if;
  if horsegpt.dm_is_minor(auth.uid()) or horsegpt.dm_is_minor(p_user) then
    raise exception 'HG_DM_NOT_ALLOWED: youth_rule' using errcode = '42501';
  end if;
  v_why := horsegpt.dm_can_message(p_user);
  if v_why <> 'ok' then raise exception 'HG_DM_NOT_ALLOWED: %', v_why using errcode = '42501'; end if;
  select l.link_id into v_other from horsegpt_lockbox.links l where l.user_id = p_user;
  if not exists (select 1 from horsegpt_lockbox.sealed_keys k where k.link_id = v_other and k.revoked_at is null) then
    raise exception 'HG_NO_KEY: they need to open Messages on their phone once first' using errcode = '42501';
  end if;
  select a.thread_id into v_t from horsegpt_lockbox.dm_members a
    join horsegpt_lockbox.dm_members b on b.thread_id = a.thread_id and b.link_id = v_other
    join horsegpt_lockbox.dm_threads t on t.id = a.thread_id and t.kind = 'direct' and t.sealed
   where a.link_id = v_me limit 1;
  if v_t is null then
    insert into horsegpt_lockbox.dm_threads (sealed, no_ai, no_ai_by) values (true, true, v_me) returning id into v_t;
    insert into horsegpt_lockbox.dm_members (thread_id, link_id) values (v_t, v_me);
    insert into horsegpt_lockbox.dm_members (thread_id, link_id) values (v_t, v_other);
  end if;
  return v_t;
end $$;
alter function horsegpt.dm_sealed_open(uuid) owner to postgres;
revoke all on function horsegpt.dm_sealed_open(uuid) from public, anon;
grant execute on function horsegpt.dm_sealed_open(uuid) to authenticated, service_role;

create function horsegpt.dm_sealed_keys(p_thread uuid)
  returns table (key_id uuid, user_id uuid, mine boolean, public_jwk jsonb)
  language sql stable security definer set search_path = ''
as $$
  select k.id, horsegpt.user_of_link(k.link_id), k.link_id = horsegpt_lockbox.my_link(), k.public_jwk
    from horsegpt_lockbox.dm_members m
    join horsegpt_lockbox.dm_threads t on t.id = m.thread_id and t.sealed
    join horsegpt_lockbox.sealed_keys k on k.link_id = m.link_id and k.revoked_at is null
   where m.thread_id = p_thread and horsegpt.dm_thread_access(p_thread)
   order by k.created_at;
$$;
alter function horsegpt.dm_sealed_keys(uuid) owner to postgres;
revoke all on function horsegpt.dm_sealed_keys(uuid) from public, anon;
grant execute on function horsegpt.dm_sealed_keys(uuid) to authenticated, service_role;

create function horsegpt.dm_sealed_send(p_thread uuid, p_box text, p_client_id uuid default null) returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare v_id uuid;
begin
  if not exists (select 1 from horsegpt_lockbox.dm_threads t where t.id = p_thread and t.sealed) then
    raise exception 'HG_NOT_SEALED' using errcode = '22023';
  end if;
  if coalesce(char_length(p_box), 0) not between 2 and 60000 or left(p_box, 1) <> '{' then
    raise exception 'HG_BAD_BOX: that message could not be locked' using errcode = '22023';
  end if;
  v_id := horsegpt.dm_send_v2(p_thread, 'Sealed message', '[]'::jsonb, null, p_client_id, null, 'plain', false);
  insert into horsegpt_lockbox.dm_sealed_boxes (message_id, box) values (v_id, p_box) on conflict (message_id) do nothing;
  return v_id;
end $$;
alter function horsegpt.dm_sealed_send(uuid, text, uuid) owner to postgres;
revoke all on function horsegpt.dm_sealed_send(uuid, text, uuid) from public, anon;
grant execute on function horsegpt.dm_sealed_send(uuid, text, uuid) to authenticated, service_role;

create function horsegpt.dm_sealed_boxes(p_ids uuid[])
  returns table (message_id uuid, box text)
  language sql stable security definer set search_path = ''
as $$
  select b.message_id, b.box from horsegpt_lockbox.dm_sealed_boxes b
   where b.message_id = any (p_ids[1:200]) and horsegpt.dm_message_ok(b.message_id) is not null;
$$;
alter function horsegpt.dm_sealed_boxes(uuid[]) owner to postgres;
revoke all on function horsegpt.dm_sealed_boxes(uuid[]) from public, anon;
grant execute on function horsegpt.dm_sealed_boxes(uuid[]) to authenticated, service_role;

CREATE OR REPLACE FUNCTION horsegpt.dm_ai_ok(p_thread uuid) returns boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  select horsegpt.dm_thread_access(p_thread)
     and not coalesce((select t.no_ai or t.sealed from horsegpt_lockbox.dm_threads t where t.id = p_thread), false);
$$;

CREATE OR REPLACE FUNCTION horsegpt.dm_open(p_user uuid) returns uuid
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
declare v_me uuid := horsegpt_lockbox.my_link(); v_other uuid; v_t uuid; v_why text := horsegpt.dm_can_message(p_user);
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if v_why <> 'ok' then raise exception 'HG_DM_NOT_ALLOWED: %', v_why using errcode = '42501'; end if;
  select l.link_id into v_other from horsegpt_lockbox.links l where l.user_id = p_user;
  select a.thread_id into v_t from horsegpt_lockbox.dm_members a
    join horsegpt_lockbox.dm_members b on b.thread_id = a.thread_id and b.link_id = v_other
    join horsegpt_lockbox.dm_threads t on t.id = a.thread_id and t.kind = 'direct' and not t.sealed
   where a.link_id = v_me limit 1;
  if v_t is null then
    insert into horsegpt_lockbox.dm_threads default values returning id into v_t;
    insert into horsegpt_lockbox.dm_members (thread_id, link_id) values (v_t, v_me), (v_t, v_other);
  end if;
  return v_t;
end $$;
