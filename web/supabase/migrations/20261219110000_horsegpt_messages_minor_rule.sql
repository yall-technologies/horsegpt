-- Messages (BarnLine) change file M2: the minor rule and parent controls (BarnLine spec v2, Sections 3.2 and 6.4;
-- stop-ship BL-11). Kinnon's rule: no adult-to-minor private messages; a minor's own linked parent may message them.
-- Today dm_can_message lets an adult and a minor message when the minor follows the adult or they share a team.
-- Undo: undo/UNDO_20261219110000_horsegpt_messages_minor_rule.sql (restores the old body; the new table stays unused,
-- so this file creates it only if missing and a redo after the undo works).
--
-- What it does, in order:
--   1. horsegpt_lockbox.minor_message_controls: one row per minor, set by a linked parent (messages on, child can read).
--      Lockbox pattern: no member grants, no policies; read and written only through security-definer functions.
--   2. dm_is_minor(user) and dm_is_linked_parent(parent, minor): the two facts the rule needs.
--   3. dm_can_message(other) replaced (same name and arguments, so every caller keeps working):
--        adult and minor, either direction, and the adult is not that minor's approved, unended linked parent -> youth_rule
--        a minor whose parent turned messages off, either direction, except with that parent                 -> messages_off
--      Blocks, self, signed-out and closed accounts work as before. Minor to minor and adult to adult are not limited.
--      The refusal word stays 'youth_rule' because the app and other apps already show a line for it.
--   4. guardian_message_controls_set(teen, messages_on, child_can_read): the linked parent's switch, logged.
-- Built-in check: dm thread and message counts are the same before and after.
-- Touches horsegpt and horsegpt_lockbox only. Nothing in mail, fleet_ops or yalls_id.

create temp table _m2_before as
select (select count(*) from horsegpt_lockbox.dm_threads) threads,
       (select count(*) from horsegpt_lockbox.dm_messages) messages;

-- 1. Parent controls for a minor's messages.
create table if not exists horsegpt_lockbox.minor_message_controls (
  minor_link uuid primary key references horsegpt_lockbox.links (link_id) on delete cascade,
  messages_on boolean not null default true,
  child_can_read boolean not null default true,
  set_by uuid not null references horsegpt_lockbox.links (link_id),
  set_at timestamptz not null default now()
);
alter table horsegpt_lockbox.minor_message_controls owner to postgres;
alter table horsegpt_lockbox.minor_message_controls enable row level security;
alter table horsegpt_lockbox.minor_message_controls force row level security;
revoke all on horsegpt_lockbox.minor_message_controls from public, anon, authenticated;
grant all on horsegpt_lockbox.minor_message_controls to service_role;

-- 2. Who is a minor, and who is a minor's linked parent.
create function horsegpt.dm_is_minor(p_user uuid) returns boolean
  language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from horsegpt.accounts a
                 where a.user_id = p_user
                   and (a.adult_on > current_date or a.age_group = '13_17'));
$$;
alter function horsegpt.dm_is_minor(uuid) owner to postgres;

create function horsegpt.dm_is_linked_parent(p_parent uuid, p_minor uuid) returns boolean
  language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from horsegpt_lockbox.guardian_links g
                 join horsegpt_lockbox.links lp on lp.link_id = g.guardian_link
                 join horsegpt_lockbox.links lm on lm.link_id = g.minor_link
                 where lp.user_id = p_parent and lm.user_id = p_minor
                   and g.approved_at is not null and g.ended_at is null)
     and not horsegpt.dm_is_minor(p_parent);
$$;
alter function horsegpt.dm_is_linked_parent(uuid, uuid) owner to postgres;

create function horsegpt.dm_messages_off(p_minor uuid) returns boolean
  language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from horsegpt_lockbox.minor_message_controls c
                 join horsegpt_lockbox.links l on l.link_id = c.minor_link
                 where l.user_id = p_minor and c.messages_on is false)
     and horsegpt.dm_is_minor(p_minor);
$$;
alter function horsegpt.dm_messages_off(uuid) owner to postgres;

-- 3. The rule. Same signature as before, so dm_open, dm_send and every other caller use it unchanged.
create or replace function horsegpt.dm_can_message(p_other uuid) returns text
  language sql stable security definer set search_path = ''
as $$
  select case
    when not horsegpt.is_member() then 'signed_out'
    when p_other = (select auth.uid()) then 'self'
    when not horsegpt.account_active(p_other) then 'unavailable'
    when horsegpt.blocked_either(p_other) then 'unavailable'
    when horsegpt.dm_is_minor(p_other) <> horsegpt.dm_is_minor((select auth.uid()))
         and not horsegpt.dm_is_linked_parent((select auth.uid()), p_other)
         and not horsegpt.dm_is_linked_parent(p_other, (select auth.uid()))
      then 'youth_rule'
    when horsegpt.dm_messages_off(p_other) and not horsegpt.dm_is_linked_parent((select auth.uid()), p_other)
      then 'messages_off'
    when horsegpt.dm_messages_off((select auth.uid())) and not horsegpt.dm_is_linked_parent(p_other, (select auth.uid()))
      then 'messages_off'
    else 'ok' end;
$$;

-- 4. The linked parent's switch for one teen. Logged in audit_log (no message text).
create function horsegpt.guardian_message_controls_set(p_teen uuid, p_messages_on boolean, p_child_can_read boolean)
  returns void
  language plpgsql security definer set search_path = ''
as $$
declare v_t uuid := horsegpt.guardian_teen_link(p_teen); v_me uuid := horsegpt_lockbox.my_link();
begin
  if v_t is null then raise exception 'HG_NOT_PARENT: only a linked parent can change this' using errcode = '42501'; end if;
  insert into horsegpt_lockbox.minor_message_controls (minor_link, messages_on, child_can_read, set_by, set_at)
  values (v_t, coalesce(p_messages_on, true), coalesce(p_child_can_read, true), v_me, now())
  on conflict (minor_link) do update
    set messages_on = excluded.messages_on, child_can_read = excluded.child_can_read,
        set_by = excluded.set_by, set_at = excluded.set_at;
  insert into horsegpt.audit_log (actor, action, target_kind, target_id, after)
  values ((select auth.uid()), 'messages.parent_control', 'minor', v_t::text,
          jsonb_build_object('messages_on', coalesce(p_messages_on, true), 'child_can_read', coalesce(p_child_can_read, true)));
end $$;
alter function horsegpt.guardian_message_controls_set(uuid, boolean, boolean) owner to postgres;

create function horsegpt.guardian_message_controls(p_teen uuid)
  returns table (messages_on boolean, child_can_read boolean, set_at timestamptz)
  language plpgsql stable security definer set search_path = ''
as $$
declare v_t uuid := horsegpt.guardian_teen_link(p_teen);
begin
  if v_t is null then raise exception 'HG_NOT_PARENT: only a linked parent can see this' using errcode = '42501'; end if;
  return query
    select coalesce(c.messages_on, true), coalesce(c.child_can_read, true), c.set_at
    from (select 1) one left join horsegpt_lockbox.minor_message_controls c on c.minor_link = v_t;
end $$;
alter function horsegpt.guardian_message_controls(uuid) owner to postgres;

revoke all on function horsegpt.dm_is_minor(uuid) from public, anon;
grant execute on function horsegpt.dm_is_minor(uuid) to authenticated, service_role;
revoke all on function horsegpt.dm_is_linked_parent(uuid, uuid) from public, anon;
grant execute on function horsegpt.dm_is_linked_parent(uuid, uuid) to authenticated, service_role;
revoke all on function horsegpt.dm_messages_off(uuid) from public, anon;
grant execute on function horsegpt.dm_messages_off(uuid) to authenticated, service_role;
revoke all on function horsegpt.guardian_message_controls_set(uuid, boolean, boolean) from public, anon;
grant execute on function horsegpt.guardian_message_controls_set(uuid, boolean, boolean) to authenticated, service_role;
revoke all on function horsegpt.guardian_message_controls(uuid) from public, anon;
grant execute on function horsegpt.guardian_message_controls(uuid) to authenticated, service_role;

do $$
declare b record;
begin
  select * into b from _m2_before;
  if b.threads <> (select count(*) from horsegpt_lockbox.dm_threads)
     or b.messages <> (select count(*) from horsegpt_lockbox.dm_messages) then
    raise exception 'M2 check failed: message counts changed';
  end if;
end $$;
