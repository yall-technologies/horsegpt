-- Undoes 20261224123000: a renewed child invite is no longer tied to the child, and an old one can be renewed again.
-- The replaced_by column stays, empty of use, so nothing saved is lost.
CREATE OR REPLACE FUNCTION horsegpt.invite_resend(p_id uuid)
 RETURNS TABLE(id uuid, code text, expires_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_old horsegpt.invite_links%rowtype; v_email text; v_phone text; v_note text; v_new record;
begin
  select * into v_old from horsegpt.invite_links i where i.id = p_id;
  if not found or v_old.created_by is distinct from (select auth.uid()) or not horsegpt.is_member() then
    raise exception 'Not your invite' using errcode = '42501';
  end if;
  if v_old.used_at is not null then raise exception 'HG_INVITE_USED: this person already joined' using errcode = '22023'; end if;
  if v_old.revoked_at is null and v_old.expires_at >= now() then
    raise exception 'HG_INVITE_LIVE: this invite still works' using errcode = '22023';
  end if;
  select c.email, c.phone, c.note into v_email, v_phone, v_note from horsegpt_lockbox.invite_contacts c where c.invite_id = p_id;
  if v_email is not null then
    select * into v_new from horsegpt.create_invite(v_email, v_old.label, v_old.channel);
  else
    select * into v_new from horsegpt.create_phone_invite(v_phone, v_old.label, v_old.channel);
  end if;
  update horsegpt.invite_links set team_profile_id = v_old.team_profile_id, team_role = v_old.team_role
   where horsegpt.invite_links.id = v_new.id;
  update horsegpt_lockbox.invite_contacts set note = v_note where invite_id = v_new.id;
  return query select v_new.id, v_new.code, v_new.expires_at;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.guardian_release_child(p_child uuid, p_email text)
 RETURNS TABLE(id uuid, code text, expires_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_link uuid := horsegpt_lockbox.my_link(); c horsegpt_lockbox.child_riders%rowtype; v_inv record;
begin
  select * into c from horsegpt_lockbox.child_riders ch where ch.id = p_child and ch.guardian_link = v_link and ch.moved_at is null;
  if not found then raise exception 'Not your child rider' using errcode = '42501'; end if;
  if c.thirteen_on > current_date then
    raise exception 'HG_UNDER_13: a child can have their own account from age 13' using errcode = '22023';
  end if;
  select * into v_inv from horsegpt.create_invite(p_email, 'Own account for ' || horsegpt.initials(c.first_name, c.last_name), 'email');
  update horsegpt_lockbox.child_riders set release_invite_id = v_inv.id where horsegpt_lockbox.child_riders.id = p_child;
  return query select v_inv.id, v_inv.code, v_inv.expires_at;
end $function$;

drop function if exists horsegpt.my_replaced_invites();
