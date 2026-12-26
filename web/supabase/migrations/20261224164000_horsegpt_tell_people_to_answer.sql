-- Tells people when something waits for their yes, and tells the asker the answer. Before, a horse offered to a member, a person added to a horse and
-- a member linked to a business sat on the "Invites and requests" page with no alert. Three triggers and two replaced functions, no saved row changes.
-- Undo: supabase/undo/UNDO_20261224164000_horsegpt_tell_people_to_answer.sql

create or replace function horsegpt.tell_tie_waiting() returns trigger
language plpgsql security definer set search_path to ''
as $$
declare v_horse text; v_owner uuid; v_party uuid; v_who text;
begin
  if new.created_by is null then return null; end if; -- loads and imports never send alerts
  select a.name, a.owner_id into v_horse, v_owner from horsegpt.animals a where a.id = new.animal_id;
  v_party := coalesce(new.party_user_id, (select p.owner_id from horsegpt.profiles p where p.id = new.party_profile_id));
  if new.status = 'pending' then
    v_who := coalesce(horsegpt.display_name(new.created_by), 'A member');
    if new.created_by = v_party then
      perform horsegpt.notify(v_owner, 'horses', 'tie_request', v_who || ' asked to be listed on ' || v_horse, null, '/needs-you', new.created_by, 'animal', new.animal_id);
    else
      perform horsegpt.notify(v_party, 'horses', 'tie_invite', v_who || ' added you to ' || v_horse, 'It waits for your yes.', '/needs-you', new.created_by, 'animal', new.animal_id);
    end if;
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status in ('active', 'declined') then
    perform horsegpt.notify(new.created_by, 'horses', 'tie_answer', case when new.status = 'active' then 'Accepted: ' else 'Declined: ' end || 'your request on ' || v_horse,
                            null, '/horses/a-' || new.animal_id || '?tab=people', (select auth.uid()), 'animal', new.animal_id);
  end if;
  return null;
end $$;

create or replace function horsegpt.tell_transfer_waiting() returns trigger
language plpgsql security definer set search_path to ''
as $$
declare v_horse text; v_owner uuid; v_who text;
begin
  if new.created_by is null then return null; end if;
  select a.name, a.owner_id into v_horse, v_owner from horsegpt.animals a where a.id = new.animal_id;
  if new.status = 'pending' then
    v_who := coalesce(horsegpt.display_name(new.created_by), 'A member');
    if new.kind = 'offer' then
      perform horsegpt.notify(new.to_user, 'horses', 'transfer_offer', v_who || ' is handing ' || v_horse || ' over to you', 'It waits for your yes.', '/needs-you',
                              new.created_by, 'animal', new.animal_id);
    else
      perform horsegpt.notify(v_owner, 'horses', 'transfer_claim', v_who || ' says ' || v_horse || ' is their horse', 'Say yes only if it is.', '/needs-you',
                              new.created_by, 'animal', new.animal_id);
    end if;
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status in ('accepted', 'declined') then
    perform horsegpt.notify(new.created_by, 'horses', 'transfer_answer', case when new.status = 'accepted' then 'Accepted: ' else 'Declined: ' end || 'the hand-over of ' || v_horse,
                            null, '/horses/a-' || new.animal_id || '?tab=people', (select auth.uid()), 'animal', new.animal_id);
  end if;
  return null;
end $$;

create or replace function horsegpt.tell_business_link() returns trigger
language plpgsql security definer set search_path to ''
as $$
declare p horsegpt.profiles%rowtype;
begin
  select * into p from horsegpt.profiles where id = new.profile_id;
  if tg_op = 'INSERT' and new.status = 'pending' and p.claim_status in ('claimed', 'verified') then
    perform horsegpt.notify(p.owner_id, 'account', 'business_link', coalesce(horsegpt.display_name(new.user_id), 'A member') || ' linked themselves to ' || p.name,
                            'It counts on your page once you say yes.', '/needs-you', new.user_id, 'profile', p.id);
  elsif tg_op = 'UPDATE' and new.status is distinct from old.status and new.status in ('active', 'declined') then
    perform horsegpt.notify(new.user_id, 'account', 'business_link_answer', p.name || case when new.status = 'active' then ' confirmed your link' else ' declined your link' end,
                            null, '/profiles/' || p.slug, (select auth.uid()), 'profile', p.id);
  end if;
  return null;
end $$;

revoke all on function horsegpt.tell_tie_waiting(), horsegpt.tell_transfer_waiting(), horsegpt.tell_business_link() from public, anon, authenticated;
create trigger animal_ties_tell after insert or update of status on horsegpt.animal_ties for each row execute function horsegpt.tell_tie_waiting();
create trigger animal_transfers_tell after insert or update of status on horsegpt.animal_transfers for each row execute function horsegpt.tell_transfer_waiting();
create trigger business_links_tell after insert or update of status on horsegpt.business_links for each row execute function horsegpt.tell_business_link();

-- The alert for being added to a team led nowhere; it now opens the page with the yes and no buttons.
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
  on conflict (profile_id, user_id) do nothing;
  if not found then
    update horsegpt.org_members set role = p_role where profile_id = p_profile and user_id = v_user;
  end if;
  perform horsegpt.notify(v_user, 'account', 'team_invite', 'You were added to a team', null, '/needs-you',
                          (select auth.uid()), 'profile', p_profile);
  return v_user;
end $function$;

-- People added to a horse by email before they joined are now asked once they have. Only a confirmed email counts.
CREATE OR REPLACE FUNCTION horsegpt.ties_claim_by_email()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_hash text; v_n int;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select horsegpt.email_hash(u.email) into v_hash from auth.users u where u.id = v_me and u.email_confirmed_at is not null;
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
