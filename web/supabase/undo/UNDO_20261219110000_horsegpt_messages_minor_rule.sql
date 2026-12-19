-- Undo for migrations/20261219110000_horsegpt_messages_minor_rule.sql (Messages change file M2, the minor rule).
-- Puts dm_can_message back exactly as it was on main bb4fc4b (minors message people they follow or share a team with)
-- and removes the parent switch functions. The table horsegpt_lockbox.minor_message_controls is left in place, unused:
-- dropping it would lose parents' choices, so that needs Kinnon's go by name (BarnLine spec 6.1). No message moves.

create temp table _m2_undo_before as
select (select count(*) from horsegpt_lockbox.dm_threads) threads,
       (select count(*) from horsegpt_lockbox.dm_messages) messages;

CREATE OR REPLACE FUNCTION "horsegpt"."dm_can_message"("p_other" "uuid") RETURNS "text"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select case
    when not horsegpt.is_member() then 'signed_out'
    when p_other = (select auth.uid()) then 'self'
    when not horsegpt.account_active(p_other) then 'unavailable'
    when horsegpt.blocked_either(p_other) then 'unavailable'
    when horsegpt.is_minor_account(p_other)
         and not (horsegpt.follows_member(p_other, (select auth.uid())) or horsegpt.share_team(p_other, (select auth.uid())))
      then 'youth_rule'
    when horsegpt.is_minor_account((select auth.uid()))
         and not (horsegpt.follows_member((select auth.uid()), p_other) or horsegpt.share_team(p_other, (select auth.uid())))
      then 'youth_rule'
    else 'ok' end;
$$;

drop function if exists horsegpt.guardian_message_controls(uuid);
drop function if exists horsegpt.guardian_message_controls_set(uuid, boolean, boolean);
drop function if exists horsegpt.dm_messages_off(uuid);
drop function if exists horsegpt.dm_is_linked_parent(uuid, uuid);
drop function if exists horsegpt.dm_is_minor(uuid);

do $$
declare b record;
begin
  select * into b from _m2_undo_before;
  if b.threads <> (select count(*) from horsegpt_lockbox.dm_threads)
     or b.messages <> (select count(*) from horsegpt_lockbox.dm_messages) then
    raise exception 'M2 undo check failed: message counts changed';
  end if;
end $$;
