-- Undo 20261224207000: puts the functions and who may call them back as they were. No rows change.
CREATE OR REPLACE FUNCTION horsegpt.donation_confirm(p_donation uuid, p_session text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_d horsegpt.fundraiser_donations; v_f horsegpt.fundraisers; v_admin uuid;
begin
  select * into v_d from horsegpt.fundraiser_donations d
  where d.id = p_donation and d.donor_id = (select auth.uid()) and d.stripe_session = p_session;
  if not found then raise exception 'HG_NOT_FOUND: no such gift' using errcode = '22023'; end if;
  if v_d.status = 'paid' then return v_d.fundraiser_id; end if;
  update horsegpt.fundraiser_donations set status = 'paid', paid_at = now() where id = v_d.id;
  select * into v_f from horsegpt.fundraisers f where f.id = v_d.fundraiser_id;
  select p.owner_id into v_admin from horsegpt.profiles p where p.id = v_f.profile_id;
  perform horsegpt.notify(v_admin, 'account', 'donation', 'New gift to ' || v_f.title,
    case when v_d.show_name then horsegpt.community_name(v_d.donor_id) else 'Someone' end || ' gave $' || (v_d.amount_cents / 100)::text,
    '/community/fundraisers/' || v_f.id, case when v_d.show_name then v_d.donor_id else null end, 'fundraiser', v_f.id);
  return v_d.fundraiser_id;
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

CREATE OR REPLACE FUNCTION horsegpt.lane4_require_idempotency(p_key text, p_route text, p_user uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if p_key is null or char_length(btrim(p_key)) = 0 then
    raise exception 'HG_IDEMPOTENCY_REQUIRED' using errcode = '22023';
  end if;
  insert into horsegpt.idempotency_keys (key, route, user_id, status)
  values (btrim(p_key), p_route, p_user, 'started')
  on conflict (key) do nothing;
  if not found then
    return 'replay';
  end if;
  return 'fresh';
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.lane4_cash_transfer(p_kind text, p_amount integer, p_to_handle text, p_idem text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid := (select auth.uid());
declare v_to uuid;
declare v_id uuid;
declare v_fresh text;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  v_fresh := horsegpt.lane4_require_idempotency(p_idem, 'cash.' || p_kind, v_uid);
  if v_fresh = 'replay' then
    select t.id into v_id from horsegpt.cash_transfers t where t.idempotency_key = p_idem;
    return v_id;
  end if;
  perform horsegpt.lane4_ensure_wallet();
  if p_to_handle is not null then
    select w.owner_id into v_to from horsegpt.cash_wallets w where w.handle = p_to_handle;
  end if;
  insert into horsegpt.cash_transfers (from_owner_id, to_owner_id, to_handle, kind, amount_cents, idempotency_key, status)
  values (v_uid, v_to, p_to_handle, p_kind, p_amount, p_idem, 'pending')
  returning id into v_id;
  perform horsegpt.lane4_post_ledger(v_id, 'wallet:' || v_uid::text, 'wallet:pending', p_amount);
  return v_id;
end $function$;

grant execute on function horsegpt.donation_confirm(uuid, text) to authenticated;
grant execute on function horsegpt.promote_ident_to_yalls_id(uuid, uuid, uuid, text, text, text, text, text, text) to authenticated;
grant execute on function horsegpt.self_referral_blocked(uuid, text, text, text, text) to authenticated;
grant execute on function horsegpt.lane4_require_idempotency(text, text, uuid) to authenticated;
