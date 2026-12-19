-- Messages (BarnLine) change file M4: group and barn chats join the one message store (BarnLine spec v2, Section 6,
-- DB change M4; switch-over step E2: "both paths read the same rows"; build package W8).
--   1. dm_copy_log records every row copied or mirrored, so the undo removes exactly those and nothing else.
--   2. Every group chat row (horsegpt_lockbox.group_messages) is copied into the group's chat thread with the SAME id,
--      so reports, admin hides and unread counts that already point at that id keep working. Nothing is deleted.
--   3. Barn team notes (horsegpt.barn_messages with no single recipient) are copied into the barn page's team chat,
--      also with the same id. Notes to one person stay where they are (there are none live today).
--   4. Kept in step both ways from now on, by triggers:
--        group chat page -> new store (insert, hide, delete); new store -> group chat page (insert, hide, delete);
--        barn team note -> team chat (insert). Barn Manager keeps writing barn_messages until its own phase.
--      The old group_chat_* functions and every reader of group_messages stay as they are, so nothing else changes.
-- Undo: undo/UNDO_20261219113000_horsegpt_messages_group_copy.sql (removes the triggers and the copied rows by the
-- recorded ids; messages people wrote in either place stay).
-- Built-in check: every group chat row and every barn team note has a copy, and nothing was removed.
-- Touches horsegpt and horsegpt_lockbox only. Nothing in mail, fleet_ops or yalls_id.

create temp table _m4_before as
select (select count(*) from horsegpt_lockbox.group_messages) group_rows,
       (select count(*) from horsegpt.barn_messages) barn_rows,
       (select count(*) from horsegpt_lockbox.dm_messages) dm_rows;

-- 1. The copy record.
create table if not exists horsegpt_lockbox.dm_copy_log (
  source text not null check (source in ('group_messages', 'barn_messages', 'dm_messages')),
  source_id uuid not null,
  thread_id uuid not null,
  copied_at timestamptz not null default now(),
  primary key (source, source_id)
);
alter table horsegpt_lockbox.dm_copy_log owner to postgres;
alter table horsegpt_lockbox.dm_copy_log enable row level security;
alter table horsegpt_lockbox.dm_copy_log force row level security;
revoke all on horsegpt_lockbox.dm_copy_log from public, anon, authenticated;
grant all on horsegpt_lockbox.dm_copy_log to service_role;

-- 2. Shared helpers: the one chat thread for a group or a team, and a member row for a sender.
create function horsegpt.dm_chat_thread(p_kind text, p_target uuid) returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare v_t uuid;
begin
  if p_kind = 'group' then
    insert into horsegpt_lockbox.dm_threads (kind, group_id) values ('group', p_target)
    on conflict (group_id) where kind = 'group' do nothing;
    select t.id into v_t from horsegpt_lockbox.dm_threads t where t.kind = 'group' and t.group_id = p_target;
  else
    insert into horsegpt_lockbox.dm_threads (kind, team_id) values ('team', p_target)
    on conflict (team_id) where kind = 'team' do nothing;
    select t.id into v_t from horsegpt_lockbox.dm_threads t where t.kind = 'team' and t.team_id = p_target;
  end if;
  return v_t;
end $$;
alter function horsegpt.dm_chat_thread(text, uuid) owner to postgres;
revoke all on function horsegpt.dm_chat_thread(text, uuid) from public, anon, authenticated;
grant execute on function horsegpt.dm_chat_thread(text, uuid) to service_role;

-- Copies one group chat row into the new store (same id). Safe to call twice.
create function horsegpt.dm_mirror_group_row(p_id uuid) returns void
  language plpgsql security definer set search_path = ''
as $$
declare g record; v_t uuid;
begin
  select * into g from horsegpt_lockbox.group_messages m where m.id = p_id;
  if not found or exists (select 1 from horsegpt_lockbox.dm_messages d where d.id = p_id) then return; end if;
  v_t := horsegpt.dm_chat_thread('group', g.group_id);
  insert into horsegpt_lockbox.dm_members (thread_id, link_id) values (v_t, g.sender_link)
  on conflict (thread_id, link_id) do nothing;
  insert into horsegpt_lockbox.dm_messages (id, thread_id, sender_link, body, created_at, hidden_at, hidden_by)
  values (g.id, v_t, g.sender_link, g.body, g.created_at, g.hidden_at, g.hidden_by)
  on conflict (id) do nothing;
  update horsegpt_lockbox.dm_threads set last_message_at = greatest(last_message_at, g.created_at) where id = v_t;
  insert into horsegpt_lockbox.dm_copy_log (source, source_id, thread_id) values ('group_messages', g.id, v_t)
  on conflict do nothing;
end $$;
alter function horsegpt.dm_mirror_group_row(uuid) owner to postgres;
revoke all on function horsegpt.dm_mirror_group_row(uuid) from public, anon, authenticated;
grant execute on function horsegpt.dm_mirror_group_row(uuid) to service_role;

-- Copies one barn team note into the barn page's team chat (same id). Safe to call twice.
create function horsegpt.dm_mirror_barn_row(p_id uuid) returns void
  language plpgsql security definer set search_path = ''
as $$
declare b record; v_t uuid; v_link uuid;
begin
  select * into b from horsegpt.barn_messages m where m.id = p_id and m.to_user_id is null;
  if not found or exists (select 1 from horsegpt_lockbox.dm_messages d where d.id = p_id) then return; end if;
  select l.link_id into v_link from horsegpt_lockbox.links l where l.user_id = b.sender_id;
  if v_link is null then return; end if;
  v_t := horsegpt.dm_chat_thread('team', b.barn_id);
  insert into horsegpt_lockbox.dm_members (thread_id, link_id) values (v_t, v_link)
  on conflict (thread_id, link_id) do nothing;
  insert into horsegpt_lockbox.dm_messages (id, thread_id, sender_link, body, created_at)
  values (b.id, v_t, v_link, b.body, b.created_at)
  on conflict (id) do nothing;
  update horsegpt_lockbox.dm_threads set last_message_at = greatest(last_message_at, b.created_at) where id = v_t;
  insert into horsegpt_lockbox.dm_copy_log (source, source_id, thread_id) values ('barn_messages', b.id, v_t)
  on conflict do nothing;
end $$;
alter function horsegpt.dm_mirror_barn_row(uuid) owner to postgres;
revoke all on function horsegpt.dm_mirror_barn_row(uuid) from public, anon, authenticated;
grant execute on function horsegpt.dm_mirror_barn_row(uuid) to service_role;

-- 3. Copy what is there today, oldest first.
select horsegpt.dm_mirror_group_row(g.id) from horsegpt_lockbox.group_messages g order by g.created_at;
select horsegpt.dm_mirror_barn_row(b.id) from horsegpt.barn_messages b where b.to_user_id is null order by b.created_at;

-- 4. Keep both places in step.
create function horsegpt.dm_sync_from_group() returns trigger
  language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform horsegpt.dm_mirror_group_row(new.id);
    return new;
  elsif tg_op = 'UPDATE' then
    update horsegpt_lockbox.dm_messages d set hidden_at = new.hidden_at, hidden_by = new.hidden_by
     where d.id = new.id and (d.hidden_at is distinct from new.hidden_at or d.hidden_by is distinct from new.hidden_by);
    return new;
  end if;
  delete from horsegpt_lockbox.dm_messages d where d.id = old.id;
  return old;
end $$;
alter function horsegpt.dm_sync_from_group() owner to postgres;
revoke all on function horsegpt.dm_sync_from_group() from public, anon, authenticated;

create function horsegpt.dm_sync_to_group() returns trigger
  language plpgsql security definer set search_path = ''
as $$
declare v_group uuid; v_n int;
begin
  if tg_op = 'DELETE' then
    delete from horsegpt_lockbox.group_messages g where g.id = old.id;
    return old;
  end if;
  select t.group_id into v_group from horsegpt_lockbox.dm_threads t where t.id = new.thread_id and t.kind = 'group';
  if v_group is null then return new; end if;
  if tg_op = 'INSERT' then
    -- The old group chat page shows text only (1 to 2000 characters); photo-only or longer messages stay in Messages.
    if char_length(btrim(coalesce(new.body, ''))) between 1 and 2000 then
      insert into horsegpt_lockbox.group_messages (id, group_id, sender_link, body, created_at)
      values (new.id, v_group, new.sender_link, btrim(new.body), new.created_at)
      on conflict (id) do nothing;
      get diagnostics v_n = row_count;
      if v_n > 0 then
        insert into horsegpt_lockbox.dm_copy_log (source, source_id, thread_id) values ('dm_messages', new.id, new.thread_id)
        on conflict do nothing;
      end if;
    end if;
  else
    update horsegpt_lockbox.group_messages g set hidden_at = new.hidden_at, hidden_by = new.hidden_by
     where g.id = new.id and (g.hidden_at is distinct from new.hidden_at or g.hidden_by is distinct from new.hidden_by);
  end if;
  return new;
end $$;
alter function horsegpt.dm_sync_to_group() owner to postgres;
revoke all on function horsegpt.dm_sync_to_group() from public, anon, authenticated;

create function horsegpt.dm_sync_from_barn() returns trigger
  language plpgsql security definer set search_path = ''
as $$
begin
  perform horsegpt.dm_mirror_barn_row(new.id);
  return new;
end $$;
alter function horsegpt.dm_sync_from_barn() owner to postgres;
revoke all on function horsegpt.dm_sync_from_barn() from public, anon, authenticated;

create trigger dm_sync_from_group after insert or update of hidden_at, hidden_by or delete on horsegpt_lockbox.group_messages
  for each row execute function horsegpt.dm_sync_from_group();
create trigger dm_sync_to_group after insert or update of hidden_at, hidden_by or delete on horsegpt_lockbox.dm_messages
  for each row execute function horsegpt.dm_sync_to_group();
create trigger dm_sync_from_barn after insert on horsegpt.barn_messages
  for each row when (new.to_user_id is null) execute function horsegpt.dm_sync_from_barn();

do $$
declare b record;
begin
  select * into b from _m4_before;
  if b.group_rows <> (select count(*) from horsegpt_lockbox.group_messages)
     or b.barn_rows <> (select count(*) from horsegpt.barn_messages)
     or (select count(*) from horsegpt_lockbox.dm_messages) < b.dm_rows
     or exists (select 1 from horsegpt_lockbox.group_messages g
                where not exists (select 1 from horsegpt_lockbox.dm_messages d where d.id = g.id))
     or exists (select 1 from horsegpt.barn_messages m join horsegpt_lockbox.links l on l.user_id = m.sender_id
                where m.to_user_id is null and not exists (select 1 from horsegpt_lockbox.dm_messages d where d.id = m.id)) then
    raise exception 'M4 check failed: a chat row was not copied, or rows were removed';
  end if;
end $$;
