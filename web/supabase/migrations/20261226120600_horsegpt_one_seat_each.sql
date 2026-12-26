-- One paid seat per person: somebody already on the plan, the payer too, can't be given a second seat by email. Only that check is new.
-- Undo: web/supabase/undo/UNDO_20261226120600_horsegpt_one_seat_each.sql
CREATE OR REPLACE FUNCTION horsegpt.team_seat_add(p_sub uuid, p_email text, p_role text DEFAULT 'member'::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_email text := lower(btrim(p_email)); s horsegpt.subscriptions%rowtype; v_used int; v_id uuid;
begin
  if not horsegpt.can_manage_team(p_sub) then raise exception 'Only the plan owner or a manager can add people' using errcode = '42501'; end if;
  select * into s from horsegpt.subscriptions where id = p_sub for update;
  if not horsegpt.sub_entitled(s.status, s.grace_until) then
    raise exception 'HG_PLAN_INACTIVE: this team plan is not active' using errcode = '55000';
  end if;
  if p_role not in ('manager', 'member') then raise exception 'HG_BAD_ROLE: manager or member' using errcode = '22023'; end if;
  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'HG_BAD_EMAIL: type the email of the person you are adding' using errcode = '22023';
  end if;
  select count(*) into v_used from horsegpt.team_seats t where t.subscription_id = p_sub and t.removed_at is null;
  if v_used >= s.seats then
    raise exception 'HG_NO_SEATS: all % seats are used; add a seat first', s.seats using errcode = '54000';
  end if;
  if exists (select 1 from horsegpt.team_seats t join auth.users u on u.id = t.user_id
              where t.subscription_id = p_sub and t.removed_at is null and lower(u.email) = v_email) then
    raise exception 'HG_HAS_SEAT: that person already has a seat' using errcode = '23505';
  end if;
  insert into horsegpt.team_seats (subscription_id, email_hash, role, invited_by)
  values (p_sub, horsegpt.email_hash(v_email), p_role, (select auth.uid()))
  returning id into v_id;
  insert into horsegpt_lockbox.seat_contacts (seat_id, email) values (v_id, v_email);
  return v_id;
end $function$;
