-- Messages (BarnLine) change file M9 for build package W20: polls, checklists and event cards in any conversation
-- (BarnLine spec v2, screen M18, DB change M9).
--   1. New lockbox tables: dm_polls (one per message; multi-choice; closed_at), dm_poll_options (media_ref for a photo
--      option), dm_poll_votes (one row per member per option; a member's vote is replaced, so a double tap counts once);
--      dm_checklists, dm_checklist_items (done_by, done_at, barn_task_ref for Barn Manager's door, empty until Phase 4);
--      dm_event_refs (event id only; RSVPs stay in Events).
--   2. Each object is a message (its question or title is the text, so search, reports, the parent view and side
--      threads work unchanged) plus its row here. dm_objects_for(ids) returns the objects for one screen.
--   3. Functions: dm_poll_create, dm_poll_vote, dm_poll_close, dm_checklist_create, dm_checklist_add, dm_checklist_tick,
--      dm_event_share.
--   Settings row messages_poll_options_max (empty = no cap). Switches messages_polls_on, messages_checklists_on,
--   messages_events_in_chat_on.
--   Not here: the spec's separate event chats need a new thread kind; widening dm_threads_kind_check means dropping it
--   (a hard stop), so event chats wait for Kinnon's go. Event cards work in every chat now.
-- Undo: undo/UNDO_20261219121000_horsegpt_messages_chat_objects.sql.
-- Touches horsegpt and horsegpt_lockbox only. Nothing in mail, fleet_ops or yalls_id.

create table if not exists horsegpt_lockbox.dm_polls (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null unique references horsegpt_lockbox.dm_messages (id) on delete cascade,
  multi boolean not null default false,
  closed_at timestamptz,
  created_at timestamptz not null default now());
create table if not exists horsegpt_lockbox.dm_poll_options (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references horsegpt_lockbox.dm_polls (id) on delete cascade,
  position integer not null,
  label text not null check (char_length(btrim(label)) between 1 and 200),
  media_ref text check (media_ref is null or char_length(media_ref) <= 500),
  unique (poll_id, position));
create table if not exists horsegpt_lockbox.dm_poll_votes (
  option_id uuid not null references horsegpt_lockbox.dm_poll_options (id) on delete cascade,
  link_id uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  voted_at timestamptz not null default now(),
  primary key (option_id, link_id));
create table if not exists horsegpt_lockbox.dm_checklists (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null unique references horsegpt_lockbox.dm_messages (id) on delete cascade,
  created_at timestamptz not null default now());
create table if not exists horsegpt_lockbox.dm_checklist_items (
  id uuid primary key default gen_random_uuid(),
  checklist_id uuid not null references horsegpt_lockbox.dm_checklists (id) on delete cascade,
  position integer not null,
  label text not null check (char_length(btrim(label)) between 1 and 200),
  done_by uuid references horsegpt_lockbox.links (link_id) on delete set null,
  done_at timestamptz,
  barn_task_ref uuid);
create index if not exists dm_checklist_items_list on horsegpt_lockbox.dm_checklist_items (checklist_id, position);
create table if not exists horsegpt_lockbox.dm_event_refs (
  message_id uuid primary key references horsegpt_lockbox.dm_messages (id) on delete cascade,
  event_id uuid not null references horsegpt.events (id) on delete cascade);

alter table horsegpt_lockbox.dm_polls enable row level security;
alter table horsegpt_lockbox.dm_poll_options enable row level security;
alter table horsegpt_lockbox.dm_poll_votes enable row level security;
alter table horsegpt_lockbox.dm_checklists enable row level security;
alter table horsegpt_lockbox.dm_checklist_items enable row level security;
alter table horsegpt_lockbox.dm_event_refs enable row level security;
revoke all on horsegpt_lockbox.dm_polls, horsegpt_lockbox.dm_poll_options, horsegpt_lockbox.dm_poll_votes,
              horsegpt_lockbox.dm_checklists, horsegpt_lockbox.dm_checklist_items, horsegpt_lockbox.dm_event_refs
  from public, anon, authenticated;

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, nullable, label, category, unit) values
  ('messages_poll_options_max', 'null'::jsonb, false, true, 'Most choices in one poll or items in one checklist. Empty: no cap.',
   'integer', 2, 1000, true, 'Poll choices', 'Messages', 'choices')
on conflict (key) do nothing;

insert into horsegpt.feature_switches (key, enabled, members_can_read, note) values
  ('messages_polls_on', true, true, 'Messages: off hides "Poll" in the + sheet. Polls already sent stay readable.'),
  ('messages_checklists_on', true, true, 'Messages: off hides "Checklist" in the + sheet.'),
  ('messages_events_in_chat_on', true, true, 'Messages: off hides "Share an event" in the + sheet.')
on conflict (key) do nothing;

-- Labels: trimmed, not empty, within the Admin cap.
create function horsegpt.dm_clean_labels(p_labels text[]) returns text[]
  language plpgsql stable security definer set search_path = ''
as $$
declare v text[] := array(select btrim(x) from unnest(coalesce(p_labels, '{}'::text[])) x where btrim(x) <> '');
        v_cap int := horsegpt.setting_int('messages_poll_options_max');
begin
  if v_cap is not null and cardinality(v) > v_cap then
    raise exception 'HG_TOO_MANY: up to % choices', v_cap using errcode = '22023';
  end if;
  return v;
end $$;
alter function horsegpt.dm_clean_labels(text[]) owner to postgres;
revoke all on function horsegpt.dm_clean_labels(text[]) from public, anon, authenticated;

-- Polls.
create function horsegpt.dm_poll_create(p_thread uuid, p_question text, p_options text[], p_multi boolean default false,
                                        p_client_id uuid default null) returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare v_opts text[] := horsegpt.dm_clean_labels(p_options); v_msg uuid; v_poll uuid;
begin
  if cardinality(v_opts) < 2 then raise exception 'HG_POLL_CHOICES: give at least two choices' using errcode = '22023'; end if;
  v_msg := horsegpt.dm_send_ex(p_thread, p_question, '[]'::jsonb, null, p_client_id);
  select p.id into v_poll from horsegpt_lockbox.dm_polls p where p.message_id = v_msg;
  if v_poll is not null then return v_msg; end if;
  insert into horsegpt_lockbox.dm_polls (message_id, multi) values (v_msg, coalesce(p_multi, false)) returning id into v_poll;
  insert into horsegpt_lockbox.dm_poll_options (poll_id, position, label)
  select v_poll, o.n, o.label from unnest(v_opts) with ordinality o(label, n);
  return v_msg;
end $$;
alter function horsegpt.dm_poll_create(uuid, text, text[], boolean, uuid) owner to postgres;
revoke all on function horsegpt.dm_poll_create(uuid, text, text[], boolean, uuid) from public, anon;
grant execute on function horsegpt.dm_poll_create(uuid, text, text[], boolean, uuid) to authenticated, service_role;

-- My vote replaces my earlier one (empty = take my vote back).
create function horsegpt.dm_poll_vote(p_message uuid, p_options uuid[]) returns void
  language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link(); p record;
begin
  select pl.id, pl.multi, pl.closed_at into p from horsegpt_lockbox.dm_polls pl where pl.message_id = p_message;
  if v_me is null or p.id is null or horsegpt.dm_message_ok(p_message) is null then
    raise exception 'Poll not found' using errcode = '42501';
  end if;
  if p.closed_at is not null then raise exception 'HG_POLL_CLOSED: this poll is closed' using errcode = '42501'; end if;
  if not p.multi and cardinality(coalesce(p_options, '{}')) > 1 then raise exception 'HG_ONE_CHOICE' using errcode = '22023'; end if;
  if exists (select 1 from unnest(coalesce(p_options, '{}')) x
             where not exists (select 1 from horsegpt_lockbox.dm_poll_options o where o.id = x and o.poll_id = p.id)) then
    raise exception 'HG_BAD_CHOICE' using errcode = '22023';
  end if;
  delete from horsegpt_lockbox.dm_poll_votes v using horsegpt_lockbox.dm_poll_options o
   where v.option_id = o.id and o.poll_id = p.id and v.link_id = v_me;
  insert into horsegpt_lockbox.dm_poll_votes (option_id, link_id)
  select distinct x, v_me from unnest(coalesce(p_options, '{}')) x;
end $$;
alter function horsegpt.dm_poll_vote(uuid, uuid[]) owner to postgres;
revoke all on function horsegpt.dm_poll_vote(uuid, uuid[]) from public, anon;
grant execute on function horsegpt.dm_poll_vote(uuid, uuid[]) to authenticated, service_role;

create function horsegpt.dm_poll_close(p_message uuid) returns void
  language plpgsql security definer set search_path = ''
as $$
begin
  update horsegpt_lockbox.dm_polls p set closed_at = now()
    from horsegpt_lockbox.dm_messages d
   where p.message_id = p_message and d.id = p.message_id and d.sender_link = horsegpt_lockbox.my_link() and p.closed_at is null;
  if not found then raise exception 'Poll not found' using errcode = '42501'; end if;
end $$;
alter function horsegpt.dm_poll_close(uuid) owner to postgres;
revoke all on function horsegpt.dm_poll_close(uuid) from public, anon;
grant execute on function horsegpt.dm_poll_close(uuid) to authenticated, service_role;

-- Checklists: anyone in the conversation ticks or adds items.
create function horsegpt.dm_checklist_create(p_thread uuid, p_title text, p_items text[], p_client_id uuid default null)
  returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare v_items text[] := horsegpt.dm_clean_labels(p_items); v_msg uuid; v_list uuid;
begin
  if cardinality(v_items) < 1 then raise exception 'HG_EMPTY: add at least one item' using errcode = '22023'; end if;
  v_msg := horsegpt.dm_send_ex(p_thread, p_title, '[]'::jsonb, null, p_client_id);
  if exists (select 1 from horsegpt_lockbox.dm_checklists c where c.message_id = v_msg) then return v_msg; end if;
  insert into horsegpt_lockbox.dm_checklists (message_id) values (v_msg) returning id into v_list;
  insert into horsegpt_lockbox.dm_checklist_items (checklist_id, position, label)
  select v_list, i.n, i.label from unnest(v_items) with ordinality i(label, n);
  return v_msg;
end $$;
alter function horsegpt.dm_checklist_create(uuid, text, text[], uuid) owner to postgres;
revoke all on function horsegpt.dm_checklist_create(uuid, text, text[], uuid) from public, anon;
grant execute on function horsegpt.dm_checklist_create(uuid, text, text[], uuid) to authenticated, service_role;

create function horsegpt.dm_checklist_add(p_message uuid, p_label text) returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare v_list uuid; v_id uuid; v_cap int := horsegpt.setting_int('messages_poll_options_max');
begin
  select c.id into v_list from horsegpt_lockbox.dm_checklists c where c.message_id = p_message;
  if v_list is null or horsegpt.dm_message_ok(p_message) is null then raise exception 'Checklist not found' using errcode = '42501'; end if;
  if nullif(btrim(coalesce(p_label, '')), '') is null then raise exception 'HG_EMPTY' using errcode = '22023'; end if;
  if v_cap is not null and (select count(*) from horsegpt_lockbox.dm_checklist_items i where i.checklist_id = v_list) >= v_cap then
    raise exception 'HG_TOO_MANY: up to % items', v_cap using errcode = '22023';
  end if;
  insert into horsegpt_lockbox.dm_checklist_items (checklist_id, position, label)
  values (v_list, coalesce((select max(i.position) from horsegpt_lockbox.dm_checklist_items i where i.checklist_id = v_list), 0) + 1,
          btrim(p_label))
  returning id into v_id;
  return v_id;
end $$;
alter function horsegpt.dm_checklist_add(uuid, text) owner to postgres;
revoke all on function horsegpt.dm_checklist_add(uuid, text) from public, anon;
grant execute on function horsegpt.dm_checklist_add(uuid, text) to authenticated, service_role;

create function horsegpt.dm_checklist_tick(p_item uuid, p_done boolean) returns void
  language plpgsql security definer set search_path = ''
as $$
declare v_msg uuid;
begin
  select c.message_id into v_msg from horsegpt_lockbox.dm_checklist_items i
  join horsegpt_lockbox.dm_checklists c on c.id = i.checklist_id where i.id = p_item;
  if v_msg is null or horsegpt.dm_message_ok(v_msg) is null then raise exception 'Item not found' using errcode = '42501'; end if;
  update horsegpt_lockbox.dm_checklist_items
     set done_by = case when p_done then horsegpt_lockbox.my_link() end, done_at = case when p_done then now() end
   where id = p_item;
end $$;
alter function horsegpt.dm_checklist_tick(uuid, boolean) owner to postgres;
revoke all on function horsegpt.dm_checklist_tick(uuid, boolean) from public, anon;
grant execute on function horsegpt.dm_checklist_tick(uuid, boolean) to authenticated, service_role;

-- Event cards: an event that isn't hidden, shared as a message with its name as the text.
create function horsegpt.dm_event_share(p_thread uuid, p_event uuid, p_note text default null, p_client_id uuid default null)
  returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare v_name text; v_msg uuid;
begin
  select e.name into v_name from horsegpt.events e where e.id = p_event and e.hidden_at is null;
  if v_name is null then raise exception 'Event not found' using errcode = '42501'; end if;
  v_msg := horsegpt.dm_send_ex(p_thread, coalesce(nullif(btrim(coalesce(p_note, '')), ''), v_name), '[]'::jsonb, null, p_client_id);
  insert into horsegpt_lockbox.dm_event_refs (message_id, event_id) values (v_msg, p_event) on conflict do nothing;
  return v_msg;
end $$;
alter function horsegpt.dm_event_share(uuid, uuid, text, uuid) owner to postgres;
revoke all on function horsegpt.dm_event_share(uuid, uuid, text, uuid) from public, anon;
grant execute on function horsegpt.dm_event_share(uuid, uuid, text, uuid) to authenticated, service_role;

-- The objects on one screen of messages: { kind: poll | checklist | event, ... } per message I can read.
create function horsegpt.dm_objects_for(p_ids uuid[])
  returns table (message_id uuid, object jsonb)
  language sql stable security definer set search_path = ''
as $$
  with ok as (select d.id, d.sender_link from horsegpt_lockbox.dm_messages d
              where d.id = any (p_ids[1:200]) and horsegpt.dm_message_ok(d.id) is not null),
  me as (select horsegpt_lockbox.my_link() l)
  select ok.id, jsonb_build_object('kind', 'poll', 'multi', p.multi, 'closed', p.closed_at is not null,
           'mine', ok.sender_link = me.l,
           'voters', (select count(distinct v.link_id) from horsegpt_lockbox.dm_poll_votes v
                      join horsegpt_lockbox.dm_poll_options o on o.id = v.option_id where o.poll_id = p.id),
           'options', (select jsonb_agg(jsonb_build_object('id', o.id, 'label', o.label,
                         'votes', (select count(*) from horsegpt_lockbox.dm_poll_votes v where v.option_id = o.id),
                         'mine', exists (select 1 from horsegpt_lockbox.dm_poll_votes v where v.option_id = o.id and v.link_id = me.l))
                       order by o.position) from horsegpt_lockbox.dm_poll_options o where o.poll_id = p.id))
  from ok cross join me join horsegpt_lockbox.dm_polls p on p.message_id = ok.id
  union all
  select ok.id, jsonb_build_object('kind', 'checklist', 'items',
           (select jsonb_agg(jsonb_build_object('id', i.id, 'label', i.label, 'done', i.done_at is not null,
                     'done_by', case when i.done_by is not null then horsegpt.safe_name(horsegpt.user_of_link(i.done_by)) end)
                   order by i.position) from horsegpt_lockbox.dm_checklist_items i where i.checklist_id = c.id))
  from ok join horsegpt_lockbox.dm_checklists c on c.message_id = ok.id
  union all
  select ok.id, jsonb_build_object('kind', 'event', 'id', e.id, 'name', e.name, 'starts_on', e.starts_on,
           'ends_on', e.ends_on, 'place', concat_ws(', ', nullif(e.city, ''), nullif(e.state, '')))
  from ok join horsegpt_lockbox.dm_event_refs r on r.message_id = ok.id
  join horsegpt.events e on e.id = r.event_id and e.hidden_at is null;
$$;
alter function horsegpt.dm_objects_for(uuid[]) owner to postgres;
revoke all on function horsegpt.dm_objects_for(uuid[]) from public, anon;
grant execute on function horsegpt.dm_objects_for(uuid[]) to authenticated, service_role;
