-- Lane 1 Gate 1 consent lock, broadcast caps, and HorsePages publish.
-- Undo: supabase/undo/UNDO_20261221011100_horsegpt_lane1_gate1.sql

create or replace function horsegpt.lane1_log_contact_consent(
  p_business uuid, p_version text, p_ip_hash text,
  p_tcpa boolean, p_canspam boolean, p_opt_out boolean, p_no_resell boolean
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_id uuid;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_ip_hash is null or p_ip_hash in ('', 'local') or char_length(p_ip_hash) < 32 then
    raise exception 'Consent needs a hashed request address' using errcode = '22023';
  end if;
  insert into horsegpt_lockbox.crm_contact_consents (
    member_id, business_id, consent_version, ip_hash, tcpa_ok, canspam_ok, opt_out_ok, no_resell_ok
  ) values (v_uid, p_business, p_version, p_ip_hash, p_tcpa, p_canspam, p_opt_out, p_no_resell)
  returning id into v_id;
  return v_id;
end $$;

create or replace function horsegpt.lane1_crm_contact_allowed(p_member uuid, p_business uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from horsegpt_lockbox.crm_contact_consents c
     where c.member_id = p_member and c.business_id = p_business
       and c.tcpa_ok and c.canspam_ok and c.opt_out_ok and c.no_resell_ok
  );
$$;

create or replace function horsegpt.crm_audience_contact(p_subscription uuid)
returns table(email text, phone text)
language plpgsql stable security definer set search_path = '' as $$
declare v_user uuid; v_business uuid;
begin
  select s.user_id, s.business_id into v_user, v_business
    from horsegpt.crm_subscriptions s where s.id = p_subscription;
  if v_user is null then return; end if;
  if not horsegpt.lane1_crm_contact_allowed(v_user, v_business) then
    return query select null::text, null::text;
    return;
  end if;
  if not (horsegpt.is_admin() or exists (
    select 1 from horsegpt.business_team_roles r
     where r.user_id = (select auth.uid()) and r.business_id = v_business and r.status = 'active'
  )) then
    raise exception 'Only a business team member can read CRM contact' using errcode = '42501';
  end if;
  return query select u.email::text, u.phone::text from auth.users u where u.id = v_user;
end $$;

create or replace function horsegpt.lane1_broadcast_open(p_business uuid)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare v_hour integer; v_start integer; v_end integer; v_cap integer; v_sent integer;
begin
  v_hour := extract(hour from now())::integer;
  v_start := 21;
  v_end := 8;
  v_cap := horsegpt.setting_int('follow_daily_limit', 200);
  if v_start > v_end then
    if v_hour >= v_start or v_hour < v_end then return false; end if;
  elsif v_hour >= v_start and v_hour < v_end then
    return false;
  end if;
  select count(*) into v_sent from horsegpt.crm_broadcasts b
   where b.business_id = p_business and b.created_at >= now() - interval '1 day';
  return v_sent < v_cap;
end $$;

revoke all on function horsegpt.lane1_follow_entity(uuid, text, uuid, boolean) from public, anon;
revoke all on function horsegpt.lane1_log_contact_consent(uuid, text, text, boolean, boolean, boolean, boolean) from public, anon;
revoke all on function horsegpt.lane1_crm_contact_allowed(uuid, uuid) from public, anon;
revoke all on function horsegpt.lane1_broadcast_open(uuid) from public, anon;
grant execute on function horsegpt.lane1_follow_entity(uuid, text, uuid, boolean) to authenticated;
grant execute on function horsegpt.lane1_log_contact_consent(uuid, text, text, boolean, boolean, boolean, boolean) to authenticated;
grant execute on function horsegpt.lane1_crm_contact_allowed(uuid, uuid) to authenticated;
grant execute on function horsegpt.lane1_broadcast_open(uuid) to authenticated;

create or replace function horsegpt.horsepages_publish(p_title text, p_kind text, p_town text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_id uuid;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  insert into horsegpt.horsepages_listings (owner_id, entity_uuid, title, kind, claim_status, town)
  values (v_uid, v_uid, btrim(p_title), coalesce(p_kind, 'business'), 'claimed', nullif(btrim(coalesce(p_town, '')), ''))
  returning id into v_id;
  return v_id;
end $$;

revoke all on function horsegpt.horsepages_search(text) from public;
revoke all on function horsegpt.horsepages_publish(text, text, text) from public, anon;
grant execute on function horsegpt.horsepages_search(text) to anon, authenticated;
grant execute on function horsegpt.horsepages_publish(text, text, text) to authenticated;
