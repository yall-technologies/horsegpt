-- Undoes 20261224164000: no alerts for things that wait for an answer.
drop trigger if exists animal_ties_tell on horsegpt.animal_ties;
drop trigger if exists animal_transfers_tell on horsegpt.animal_transfers;
drop trigger if exists business_links_tell on horsegpt.business_links;
drop function if exists horsegpt.tell_tie_waiting();
drop function if exists horsegpt.tell_transfer_waiting();
drop function if exists horsegpt.tell_business_link();
CREATE OR REPLACE FUNCTION horsegpt.team_add_member(p_profile uuid, p_member_no bigint, p_role text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_user uuid;
begin
  if not horsegpt.is_team_admin(p_profile) then raise exception 'Only the page owner or a team admin can add people' using errcode = '42501'; end if;
  if p_role not in ('admin', 'staff', 'client', 'vet', 'viewer') then raise exception 'HG_BAD_ROLE' using errcode = '22023'; end if;
  select a.user_id into v_user from horsegpt.accounts a where a.member_no = p_member_no and a.status = 'active';
  if v_user is null or horsegpt.blocked_either(v_user) then raise exception 'HG_NOT_FOUND: member not found' using errcode = '22023'; end if;
  if exists (select 1 from horsegpt.profiles p where p.id = p_profile and p.owner_id = v_user) then
    raise exception 'HG_OWNER: that member owns this page' using errcode = '22023';
  end if;
  insert into horsegpt.org_members (profile_id, user_id, role, status, added_by)
  values (p_profile, v_user, p_role, 'invited', (select auth.uid()))
  on conflict (profile_id, user_id) do update set role = excluded.role;
  perform horsegpt.notify(v_user, 'account', 'team_invite', 'You were added to a team', null, null,
                          (select auth.uid()), 'profile', p_profile);
  return v_user;
end $function$;
CREATE OR REPLACE FUNCTION horsegpt.ties_claim_by_email()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_hash text; v_n int;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select horsegpt.email_hash(u.email) into v_hash from auth.users u where u.id = v_me;
  if v_hash is null then return 0; end if;
  with c as (
    delete from horsegpt_lockbox.tie_invites i
     using horsegpt.animal_ties t
     where i.tie_id = t.id and i.email_hash = v_hash and t.party_user_id is null and t.status = 'active'
       and not horsegpt.animal_frozen(t.animal_id)
    returning i.tie_id)
  update horsegpt.animal_ties t set party_user_id = v_me, party_name = null, status = 'pending', responded_at = null
    from c where t.id = c.tie_id;
  get diagnostics v_n = row_count;
  return v_n;
end $function$;
