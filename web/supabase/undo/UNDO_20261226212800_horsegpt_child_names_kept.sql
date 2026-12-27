-- Undo: taking a child off writes "Removed" over their name again. Names already kept stay kept.
drop trigger if exists consent_records_taken_off_stays on horsegpt_lockbox.consent_records;
drop trigger if exists child_riders_taken_off_stays on horsegpt_lockbox.child_riders;
drop function if exists horsegpt._child_taken_off_stays();
CREATE OR REPLACE FUNCTION "horsegpt"."guardian_remove_child"("p_child" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare v_link uuid := horsegpt_lockbox.my_link(); v_prof uuid;
begin
  select profile_id into v_prof from horsegpt_lockbox.child_riders
  where id = p_child and guardian_link = v_link and moved_at is null;
  if not found then raise exception 'Not your child rider' using errcode = '42501'; end if;
  update horsegpt_lockbox.consent_records set withdrawn_at = now() where child_id = p_child and withdrawn_at is null;
  update horsegpt_lockbox.guardian_links set ended_at = now(), end_reason = 'removed' where child_id = p_child and ended_at is null;
  delete from horsegpt.profiles where id = v_prof;
  update horsegpt_lockbox.child_riders set first_name = 'Removed', last_name = 'Removed' where id = p_child;
end $$;
