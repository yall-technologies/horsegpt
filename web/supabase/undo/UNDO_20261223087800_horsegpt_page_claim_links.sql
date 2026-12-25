-- Undoes 20261223087800. Any member's link claims a page by itself again. Pages already given stay with their members;
-- the list of claims waiting for staff goes away.
drop function if exists horsegpt.claim_link_page(text);
CREATE OR REPLACE FUNCTION horsegpt.resolve_smart_link(p_token text)
 RETURNS TABLE(inviter_yalls_id uuid, target_entity_uuid uuid, intent text, campaign_tag text, status text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_hash text;
  v_row horsegpt.smart_links%rowtype;
  v_throttle integer;
  v_max integer;
  v_window integer;
begin
  if p_token is null or btrim(p_token) = '' then
    return query select null::uuid, null::uuid, null::text, null::text, 'unknown';
    return;
  end if;
  select r.max_hits, r.window_seconds into v_max, v_window
    from horsegpt.rate_limit_rules r where r.route_key = 'smart_link_open' and r.status = 'active';
  if v_max is not null and not horsegpt_lockbox.rate_ok(
    'smart_link_open', coalesce(horsegpt_lockbox.client_ip(), 'unknown'), v_max, make_interval(secs => v_window)
  ) then
    return query select null::uuid, null::uuid, null::text, null::text, 'rate_limited';
    return;
  end if;
  v_hash := encode(sha256(convert_to(btrim(p_token), 'UTF8')), 'hex');
  select * into v_row from horsegpt.smart_links s where s.token_hash = v_hash;
  if not found then
    return query select null::uuid, null::uuid, null::text, null::text, 'unknown';
    return;
  end if;
  if v_row.expires_at <= now() then
    return query select v_row.inviter_yalls_id, v_row.target_entity_uuid, v_row.intent, v_row.campaign_tag, 'expired';
    return;
  end if;
  if v_row.intent = 'business_lead' and v_row.lead_hold_expires_at is not null and v_row.lead_hold_expires_at <= now() then
    return query select v_row.inviter_yalls_id, v_row.target_entity_uuid, v_row.intent, v_row.campaign_tag, 'expired';
    return;
  end if;
  v_throttle := horsegpt.setting_int('wave_rollout_throttle', 100);
  if v_row.intent = 'first_wave' and v_throttle <= 0 then
    return query select v_row.inviter_yalls_id, v_row.target_entity_uuid, v_row.intent, v_row.campaign_tag, 'throttled';
    return;
  end if;
  return query select v_row.inviter_yalls_id, v_row.target_entity_uuid, v_row.intent, v_row.campaign_tag, 'ok';
end $function$;
CREATE OR REPLACE FUNCTION horsegpt.smart_link_hint(p_token text, p_invite_code text, p_kind text)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_status text; v_max integer; v_window integer;
begin
  select status into v_status from horsegpt.resolve_smart_link(p_token);
  if v_status is distinct from 'ok' then return null; end if;
  select r.max_hits, r.window_seconds into v_max, v_window
    from horsegpt.rate_limit_rules r where r.route_key = 'smart_link_hint' and r.status = 'active';
  if v_max is not null and not horsegpt_lockbox.rate_ok(
    'smart_link_hint', coalesce(horsegpt_lockbox.client_ip(), 'unknown'), v_max, make_interval(secs => v_window)
  ) then
    return null;
  end if;
  if p_kind = 'phone' then return horsegpt.invite_phone_hint(p_invite_code); end if;
  if p_kind = 'email' then return horsegpt.invite_email_hint(p_invite_code); end if;
  return null;
end $function$;
drop function if exists horsegpt.smart_link_rate_ok(text);
drop function if exists horsegpt.read_smart_link(text);
CREATE OR REPLACE FUNCTION horsegpt.lane1_horse_score(p_animal uuid)
 RETURNS integer
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_first text; v_last text; v_auto integer;
  v_name text; v_barn text; v_sire text;
begin
  if v_uid is null then return 0; end if;
  v_auto := horsegpt.setting_int('match_auto_link_min', 95);
  select a.first_name, a.last_name into v_first, v_last from horsegpt.accounts a where a.user_id = v_uid;
  select a.name, a.barn_name, a.sire into v_name, v_barn, v_sire from horsegpt.animals a where a.id = p_animal;
  if exists (select 1 from horsegpt.lane1_name_memory m where m.member_id = v_uid and m.animal_id = p_animal) then
    return v_auto;
  end if;
  if v_last is not null and lower(coalesce(v_barn, '')) like '%' || lower(v_last) || '%' then return 88; end if;
  if v_last is not null and lower(coalesce(v_name, '')) like '%' || lower(v_last) || '%' then return 80; end if;
  if v_first is not null and lower(coalesce(v_sire, '')) like '%' || lower(v_first) || '%' then return 70; end if;
  return 0;
end $function$;
drop function if exists horsegpt.admin_link_claims(text);
drop function if exists horsegpt.admin_decide_link_claim(uuid, boolean, text);
CREATE OR REPLACE FUNCTION horsegpt.lane1_token_matches(p_token text, p_entity uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from horsegpt.smart_links s
     where p_token is not null and length(btrim(p_token)) > 0
       and s.token_hash = encode(sha256(convert_to(btrim(p_token), 'UTF8')), 'hex')
       and s.expires_at > now()
       and (
         s.target_entity_uuid = p_entity
         or exists (
           select 1 from ident.things t
            where t.thing_uuid = s.target_entity_uuid
              and t.home_table = 'horsegpt.animals' and t.home_key = p_entity::text
         )
       )
  );
$function$;
CREATE OR REPLACE FUNCTION horsegpt.lane1_claim_bridge(p_entity uuid, p_inviter uuid, p_intent text, p_campaign text, p_token text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := (select auth.uid()); v_id uuid; v_resolved uuid;
  v_status text; v_owner uuid; v_token_ok boolean;
  v_animal_status text; v_animal_owner uuid;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  v_resolved := horsegpt.graph_resolve_uuid(p_entity);
  select t.claim_status, t.owner_user_id into v_status, v_owner from ident.things t where t.thing_uuid = v_resolved;
  select a.claim_status, a.owner_id into v_animal_status, v_animal_owner
    from ident.things t
    join horsegpt.animals a on a.id::text = t.home_key
   where t.thing_uuid = v_resolved and t.home_table = 'horsegpt.animals';
  v_token_ok := horsegpt.lane1_token_matches(p_token, v_resolved) or horsegpt.lane1_token_matches(p_token, p_entity);
  if (v_status = 'claimed' and v_owner is distinct from v_uid)
     or (v_animal_status = 'claimed' and v_animal_owner is distinct from v_uid) then
    raise exception 'This profile is already claimed' using errcode = '42501';
  end if;
  if not v_token_ok then
    if exists (
      select 1 from ident.things t
       where t.thing_uuid = v_resolved and t.home_table = 'horsegpt.animals'
         and horsegpt.lane1_horse_score(t.home_key::uuid) >= horsegpt.setting_int('match_auto_link_min', 95)
    ) then
      null;
    else
      raise exception 'A signed claim link or a verified match is required' using errcode = '42501';
    end if;
  end if;
  if coalesce(v_status, 'unclaimed') not in ('unclaimed', 'pending_verification') then
    raise exception 'This profile is not open to claim' using errcode = '42501';
  end if;
  if v_animal_status is not null and v_animal_status not in ('unclaimed', 'pending_verification') then
    raise exception 'This horse is not open to claim' using errcode = '42501';
  end if;
  if exists (
    select 1 from ident.things t
    join horsegpt.animals a on a.id::text = t.home_key
     where t.thing_uuid = v_resolved and t.home_table = 'horsegpt.animals' and a.sex = 'stallion'
  ) then
    raise exception 'Stallion claims go to the admin review queue' using errcode = '42501';
  end if;
  v_id := horsegpt.promote_ident_to_yalls_id(
    v_uid, v_resolved, p_inviter, null, null, null, null, p_intent, p_campaign
  );
  update ident.things
     set claim_status = 'claimed', owner_user_id = v_uid
   where thing_uuid = v_resolved
     and coalesce(claim_status, 'unclaimed') in ('unclaimed', 'pending_verification')
     and (owner_user_id is null or owner_user_id = v_uid);
  return v_id;
end $function$;
CREATE OR REPLACE FUNCTION horsegpt.graph_claim_invite(p_entity uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_token text; v_hours integer;
begin
  if (select auth.uid()) is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  v_hours := horsegpt.setting_int('graph_claim_invite_hours', 72);
  v_token := replace(gen_random_uuid()::text, '-', '');
  insert into horsegpt.smart_links (token_hash, inviter_yalls_id, target_entity_uuid, intent, expires_at)
  values (
    encode(sha256(convert_to(v_token, 'UTF8')), 'hex'),
    (select auth.uid()), p_entity, 'friend_invite', now() + make_interval(hours => v_hours)
  );
  return v_token;
end $function$;
CREATE OR REPLACE FUNCTION horsegpt.promote_ident_to_yalls_id(p_member_id uuid, p_entity_uuid uuid, p_inviter uuid, p_phone_hash text, p_device_hash text, p_card_fingerprint text, p_household_key text, p_intent text, p_campaign_tag text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_existing horsegpt.profile_claim_binds%rowtype; v_id uuid; v_touch text; v_days integer;
begin
  if (select auth.uid()) is null or (select auth.uid()) <> p_member_id then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if p_entity_uuid is null then
    raise exception 'Matched record is required' using errcode = '22023';
  end if;
  if p_inviter is not null and horsegpt.self_referral_blocked(
    p_inviter, p_phone_hash, p_device_hash, p_card_fingerprint, p_household_key
  ) then
    raise exception 'Self-referral blocked' using errcode = '42501';
  end if;
  select * into v_existing from horsegpt.profile_claim_binds b
   where b.member_id = p_member_id or b.target_entity_uuid = p_entity_uuid
   limit 1;
  if found then
    if v_existing.member_id = p_member_id and v_existing.target_entity_uuid = p_entity_uuid then
      return v_existing.id;
    end if;
    raise exception 'Profile already bound' using errcode = '23505';
  end if;
  insert into horsegpt.profile_claim_binds (member_id, target_entity_uuid, inviter_yalls_id, intent, campaign_tag)
  values (p_member_id, p_entity_uuid, p_inviter, p_intent, p_campaign_tag)
  returning id into v_id;
  insert into horsegpt.self_referral_guards (member_id, phone_hash, device_hash, card_fingerprint, household_key)
  values (p_member_id, p_phone_hash, p_device_hash, p_card_fingerprint, p_household_key);
  select s.value #>> '{}' into v_touch from horsegpt.system_settings s where s.key = 'attribution_first_or_last';
  v_days := horsegpt.setting_int('attribution_window_days', 30);
  insert into horsegpt.outbound_events (kind, dedupe_key, payload, occurred_at)
  values (
    'joined',
    'claim-' || p_member_id::text || '-' || p_entity_uuid::text,
    jsonb_build_object(
      'event', 'member.profile_claimed',
      'member_id', p_member_id,
      'target_entity_uuid', p_entity_uuid,
      'inviter_yalls_id', p_inviter,
      'intent', p_intent,
      'campaign_tag', p_campaign_tag,
      'attribution', coalesce(v_touch, 'first'),
      'attribution_window_days', v_days,
      'flows', jsonb_build_array(
        'affiliates', 'yalls_cash_shell', 'app_graph_hydration',
        'auto_join_circles', 'follow_to_crm', 'proactive_ai'
      )
    ),
    now()
  )
  on conflict (dedupe_key) do nothing;
  return v_id;
end $function$;
grant execute on function horsegpt.promote_ident_to_yalls_id(uuid, uuid, uuid, text, text, text, text, text, text) to authenticated;
drop function if exists horsegpt.link_claim_ask(uuid, uuid, uuid);
drop function if exists horsegpt.link_claim_give(uuid, uuid, uuid, text, text);
drop function if exists horsegpt.page_link(text, uuid);
drop function if exists horsegpt.claimable_page(uuid);
delete from core.node_sources where home_table = 'link_claims';
drop table if exists horsegpt.link_claims;
delete from horsegpt.setting_definitions where key = 'link_claims_per_day';
delete from horsegpt.system_settings where key = 'link_claims_per_day';
