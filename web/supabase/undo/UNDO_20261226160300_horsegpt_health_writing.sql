-- Undo of 20261226160300_horsegpt_health_writing.sql. Records keep what they say now; changes are no longer kept.
drop trigger if exists care_records_keep_change on horsegpt.care_records;
drop trigger if exists care_records_keep_removed on horsegpt.care_records;
drop trigger if exists care_records_hide_first on horsegpt.care_records;
drop trigger if exists care_records_files_yours on horsegpt.care_records;
drop function if exists horsegpt.care_record_files_yours();
drop function if exists horsegpt.health_link_shut(uuid, text[]);
alter table if exists horsegpt.health_shares drop column if exists left_out;
drop trigger if exists health_lists_kind on horsegpt.health_lists;
drop trigger if exists health_lists_touch on horsegpt.health_lists;
drop function if exists horsegpt.health_watch_end(uuid);
drop function if exists horsegpt.health_watch_start(uuid, timestamptz, text, uuid, text);
CREATE OR REPLACE FUNCTION horsegpt.care_invite_accept(p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_inv horsegpt.care_invites%rowtype; v_email text;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into v_inv from horsegpt.care_invites i where i.code = p_code for update;
  if not found or v_inv.revoked_at is not null or v_inv.used_at is not null or v_inv.expires_at < now() then
    raise exception 'HG_INVITE_INVALID: this invite link is used, expired or turned off' using errcode = '22023';
  end if;
  select u.email into v_email from auth.users u where u.id = v_me;
  if v_inv.invitee_email_hash is not null and v_inv.invitee_email_hash <> horsegpt.email_hash(coalesce(v_email, '')) then
    raise exception 'HG_INVITE_EMAIL: this invite is for a different email address' using errcode = '42501';
  end if;
  if v_inv.barn_id is not null then
    if exists (select 1 from horsegpt.profiles p where p.id = v_inv.barn_id and p.owner_id = v_me) then
      raise exception 'HG_OWN_BARN: you already own this barn' using errcode = '22023';
    end if;
    insert into horsegpt.barn_members (barn_id, user_id, role, can_see_health, can_see_money, can_edit, all_horses,
                                       horse_ids, invited_by, invited_at, accepted_at, health_areas)
    values (v_inv.barn_id, v_me, v_inv.role, v_inv.can_see_health, v_inv.can_see_money, v_inv.can_edit,
            v_inv.all_horses, v_inv.horse_ids, v_inv.created_by, v_inv.created_at, now(), v_inv.health_areas)
    on conflict (barn_id, user_id) do update
      set role = excluded.role, can_see_health = excluded.can_see_health, can_see_money = excluded.can_see_money,
          can_edit = excluded.can_edit, all_horses = excluded.all_horses, horse_ids = excluded.horse_ids,
          invited_by = excluded.invited_by, accepted_at = now(), removed_at = null, acts_for_owner = false,
          health_areas = excluded.health_areas;
    if v_inv.role = 'client' and cardinality(v_inv.horse_ids) > 0 then
      update horsegpt.barn_horses bh
         set client_user_id = coalesce(bh.client_user_id, v_me), billpayer_user_id = coalesce(bh.billpayer_user_id, v_me)
       where bh.barn_id = v_inv.barn_id and bh.animal_id = any (v_inv.horse_ids);
    end if;
  else
    if exists (select 1 from horsegpt.animals a where a.id = v_inv.animal_id and a.owner_id = v_me) then
      raise exception 'HG_OWN_HORSE: you already own this horse' using errcode = '22023';
    end if;
    insert into horsegpt.horse_shares (animal_id, user_id, role, can_see_health, can_see_money, can_edit, granted_by, health_areas)
    values (v_inv.animal_id, v_me, v_inv.role, v_inv.can_see_health, v_inv.can_see_money, v_inv.can_edit, v_inv.created_by,
            v_inv.health_areas)
    on conflict (animal_id, user_id) do update
      set role = excluded.role, can_see_health = excluded.can_see_health, can_see_money = excluded.can_see_money,
          can_edit = excluded.can_edit, granted_by = excluded.granted_by, revoked_at = null, expires_at = null,
          health_areas = excluded.health_areas;
  end if;
  update horsegpt.care_invites set used_by = v_me, used_at = now() where id = v_inv.id;
  return jsonb_build_object('barn_id', v_inv.barn_id, 'animal_id', v_inv.animal_id, 'role', v_inv.role);
end $function$;
drop function if exists horsegpt.health_ask_answer(uuid, boolean, integer);
drop function if exists horsegpt.health_ask(uuid, text);
drop function if exists horsegpt.health_share_note_keep(uuid, text);
drop function if exists horsegpt.health_share_note(text, text, text, text);
drop function if exists horsegpt.health_share_open(text, integer);
drop function if exists horsegpt.health_share_end(uuid);
drop function if exists horsegpt.health_share_add(uuid, text, timestamptz, text, text[], boolean);
drop function if exists horsegpt.health_longest(text);
drop function if exists horsegpt.health_list_kind();
drop function if exists horsegpt.care_record_put_back(uuid);
drop function if exists horsegpt.care_record_remove(uuid, text);
drop function if exists horsegpt.care_record_fix(uuid, jsonb, integer, text);
drop function if exists horsegpt.care_record_hide_first();
drop function if exists horsegpt.keep_record_removed();
drop function if exists horsegpt.keep_record_change();
