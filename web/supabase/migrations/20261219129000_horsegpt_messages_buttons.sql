-- Messages (BarnLine) change file M15 for build package W30: buttons on cards (BarnLine spec v2, BL-30, B-056).
--   1. dm_message_buttons: a card in a chat can carry up to six buttons that open the app that owns the thing
--      (Make offer in Marketplace, Book in Breeding or Riding, RSVP in Events, Pay in Plans and Billing, or Open).
--      A button holds a label, the owning app and a path inside HorseGPT, never money and never an outside address.
--   2. dm_send_buttons: sends a message (every dm_send_v2 rule, with an optional horse or page card) and its buttons in
--      one step. Other apps use it through Messages' server door.
--   3. dm_buttons_for: the buttons of the messages on screen, only for messages I may read.
--   4. dm_money_refs: Plans and Billing's request or payment id for a money card (pay, request, split). No amount and
--      no money logic live here; it fills when Plans and Billing's wallet door exists (Money, Phase 5).
--   Switch messages_buttons_on.
-- Undo: undo/UNDO_20261219129000_horsegpt_messages_buttons.sql.
-- Touches horsegpt and horsegpt_lockbox only. Nothing in mail, fleet_ops or yalls_id.

create table if not exists horsegpt_lockbox.dm_message_buttons (
  id bigint generated always as identity primary key,
  message_id uuid not null references horsegpt_lockbox.dm_messages (id) on delete cascade,
  slot smallint not null check (slot between 1 and 6),
  kind text not null check (kind in ('offer', 'book', 'rsvp', 'pay', 'open')),
  label text not null check (char_length(btrim(label)) between 1 and 30),
  target_app text not null check (target_app ~ '^[a-z][a-z0-9-]{1,40}$'),
  target_path text not null check (target_path ~ '^/[A-Za-z0-9][A-Za-z0-9/_?=&.%-]*$' and char_length(target_path) <= 300 and position('//' in target_path) = 0),
  unique (message_id, slot)
);
alter table horsegpt_lockbox.dm_message_buttons enable row level security;

create table if not exists horsegpt_lockbox.dm_money_refs (
  message_id uuid primary key references horsegpt_lockbox.dm_messages (id) on delete cascade,
  kind text not null check (kind in ('pay', 'request', 'split')),
  billing_ref text not null check (char_length(billing_ref) between 1 and 120),
  created_at timestamptz not null default now()
);
alter table horsegpt_lockbox.dm_money_refs enable row level security;

insert into horsegpt.feature_switches (key, enabled, members_can_read, note) values
  ('messages_buttons_on', true, true, 'Messages: off shows cards without their buttons.')
on conflict (key) do nothing;

create function horsegpt.dm_send_buttons(p_thread uuid, p_body text, p_buttons jsonb, p_card jsonb default null,
                                         p_client_id uuid default null) returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare v_id uuid; b jsonb; i int := 0;
begin
  if jsonb_typeof(coalesce(p_buttons, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_buttons, '[]'::jsonb)) > 6 then
    raise exception 'HG_BAD_BUTTONS: up to six buttons' using errcode = '22023';
  end if;
  v_id := horsegpt.dm_send_v2(p_thread, p_body, '[]'::jsonb, p_card, p_client_id, null, 'plain', false);
  if exists (select 1 from horsegpt_lockbox.dm_message_buttons x where x.message_id = v_id) then return v_id; end if;
  for b in select value from jsonb_array_elements(coalesce(p_buttons, '[]'::jsonb)) loop
    i := i + 1;
    insert into horsegpt_lockbox.dm_message_buttons (message_id, slot, kind, label, target_app, target_path)
    values (v_id, i, b ->> 'kind', btrim(b ->> 'label'), b ->> 'app', b ->> 'path');
  end loop;
  return v_id;
end $$;
alter function horsegpt.dm_send_buttons(uuid, text, jsonb, jsonb, uuid) owner to postgres;
revoke all on function horsegpt.dm_send_buttons(uuid, text, jsonb, jsonb, uuid) from public, anon;
grant execute on function horsegpt.dm_send_buttons(uuid, text, jsonb, jsonb, uuid) to authenticated, service_role;

create function horsegpt.dm_buttons_for(p_ids uuid[])
  returns table (message_id uuid, slot smallint, kind text, label text, target_app text, target_path text)
  language sql stable security definer set search_path = ''
as $$
  select b.message_id, b.slot, b.kind, b.label, b.target_app, b.target_path
    from horsegpt_lockbox.dm_message_buttons b
   where b.message_id = any (p_ids[1:200]) and horsegpt.dm_switch_on('messages_buttons_on')
     and horsegpt.dm_message_ok(b.message_id) is not null
   order by b.message_id, b.slot;
$$;
alter function horsegpt.dm_buttons_for(uuid[]) owner to postgres;
revoke all on function horsegpt.dm_buttons_for(uuid[]) from public, anon;
grant execute on function horsegpt.dm_buttons_for(uuid[]) to authenticated, service_role;
