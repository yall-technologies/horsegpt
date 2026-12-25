-- Renewing the invite a parent sent for a child's own account keeps it tied to that child. Before, the child would have joined as a stranger and their
-- rider page would have stayed behind. An invite that has a newer one in its place says so and can't be renewed again: the newer one is the only one
-- tied to the child. Changes no saved row. Undo: supabase/undo/UNDO_20261224123000_horsegpt_renewed_child_invite.sql
alter table horsegpt.invite_links add column if not exists replaced_by uuid references horsegpt.invite_links(id) on delete set null;
comment on column horsegpt.invite_links.replaced_by is 'The newer invite made in place of this one. Empty: this is the one that counts.';
create index if not exists invite_links_replaced_by_idx on horsegpt.invite_links (replaced_by);

CREATE OR REPLACE FUNCTION horsegpt.invite_resend(p_id uuid)
 RETURNS TABLE(id uuid, code text, expires_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_old horsegpt.invite_links%rowtype; v_email text; v_phone text; v_note text; v_new record;
begin
  select * into v_old from horsegpt.invite_links i where i.id = p_id for update;
  if not found or v_old.created_by is distinct from (select auth.uid()) or not horsegpt.is_member() then
    raise exception 'Not your invite' using errcode = '42501';
  end if;
  if v_old.used_at is not null then raise exception 'HG_INVITE_USED: this person already joined' using errcode = '22023'; end if;
  if v_old.replaced_by is not null then raise exception 'HG_INVITE_REPLACED: a newer link for this person is already made' using errcode = '22023'; end if;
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
  update horsegpt.invite_links set replaced_by = v_new.id where horsegpt.invite_links.id = p_id;
  update horsegpt_lockbox.invite_contacts set note = v_note where invite_id = v_new.id;
  -- A parent's invite for a child's own account must stay tied to that child, or the child joins without their rider page.
  update horsegpt_lockbox.child_riders set release_invite_id = v_new.id where release_invite_id = p_id and moved_at is null;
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
  select * into c from horsegpt_lockbox.child_riders ch where ch.id = p_child and ch.guardian_link = v_link and ch.moved_at is null for update;
  if not found then raise exception 'Not your child rider' using errcode = '42501'; end if;
  if c.thirteen_on > current_date then
    raise exception 'HG_UNDER_13: a child can have their own account from age 13' using errcode = '22023';
  end if;
  select * into v_inv from horsegpt.create_invite(p_email, 'Own account for ' || horsegpt.initials(c.first_name, c.last_name), 'email');
  -- Asking again, maybe with another email, turns the earlier invite off, so only one invite at a time can hand the page over.
  update horsegpt.invite_links i set replaced_by = v_inv.id, revoked_at = coalesce(i.revoked_at, now()) where i.id = c.release_invite_id and i.used_at is null;
  update horsegpt_lockbox.child_riders set release_invite_id = v_inv.id where horsegpt_lockbox.child_riders.id = p_child;
  return query select v_inv.id, v_inv.code, v_inv.expires_at;
end $function$;

-- Which of my invites have a newer one in their place, so the list doesn't offer to renew them again.
create or replace function horsegpt.my_replaced_invites() returns setof uuid
    language sql stable security definer
    set search_path to ''
    as $$
  select i.id from horsegpt.invite_links i
   where i.created_by = (select auth.uid()) and horsegpt.is_member() and i.replaced_by is not null and i.used_at is null;
$$;
comment on function horsegpt.my_replaced_invites() is 'My own invites that have a newer one in their place.';
revoke all on function horsegpt.my_replaced_invites() from public, anon;
grant execute on function horsegpt.my_replaced_invites() to authenticated;
