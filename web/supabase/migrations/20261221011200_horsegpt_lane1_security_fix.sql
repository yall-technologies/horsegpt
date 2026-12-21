-- Lane 1 security fixes for databases that already recorded earlier Lane 1 versions.
-- Undo: supabase/undo/UNDO_20261221011200_horsegpt_lane1_security_fix.sql

create or replace function horsegpt.lane1_follow_entity(
  p_target uuid, p_kind text, p_owner uuid, p_subscribe boolean
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_id uuid; v_limit integer; v_count integer;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  v_limit := horsegpt.setting_int('follow_daily_limit', 200);
  select count(*) into v_count from horsegpt.crm_follows f
   where f.follower_id = v_uid and f.created_at >= now() - interval '1 day';
  if v_count >= v_limit then raise exception 'Follow limit reached' using errcode = '54000'; end if;
  insert into horsegpt.crm_follows (follower_id, target_uuid, target_kind, owner_crm_id, follow_state)
  values (
    v_uid, horsegpt.graph_resolve_uuid(p_target), p_kind, p_owner,
    case when p_subscribe then 'follow_and_subscribe' else 'follow_only' end
  )
  on conflict (follower_id, target_uuid) do update
    set follow_state = excluded.follow_state
  returning id into v_id;
  return v_id;
end $$;

create or replace function horsegpt.lane1_claim_bridge(
  p_entity uuid, p_inviter uuid, p_intent text, p_campaign text, p_token text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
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
end $$;

create or replace function horsegpt.lane1_claim_horse(p_animal uuid, p_barn_name text, p_token text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_sex text; v_status text; v_owner uuid; v_auto integer; v_score integer;
  v_token_ok boolean; v_thing_owner uuid;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_animal is null then raise exception 'Horse is required' using errcode = '22023'; end if;
  v_auto := horsegpt.setting_int('match_auto_link_min', 95);
  select a.sex, coalesce(a.claim_status, 'unclaimed'), a.owner_id into v_sex, v_status, v_owner
    from horsegpt.animals a where a.id = p_animal;
  if v_status is null then raise exception 'Horse not found' using errcode = '22023'; end if;
  select t.owner_user_id into v_thing_owner from ident.things t
   where t.home_table = 'horsegpt.animals' and t.home_key = p_animal::text;
  v_score := horsegpt.lane1_horse_score(p_animal);
  v_token_ok := horsegpt.lane1_token_matches(p_token, p_animal);
  if (v_status = 'claimed' and v_owner is distinct from v_uid)
     or (v_thing_owner is not null and v_thing_owner is distinct from v_uid) then
    insert into horsegpt.lane1_admin_claim_queue (member_id, animal_id, reason, score)
    values (v_uid, p_animal, 'contested', v_score);
    return 'queued_contested';
  end if;
  if v_sex = 'stallion' then
    insert into horsegpt.lane1_admin_claim_queue (member_id, animal_id, reason, score)
    values (v_uid, p_animal, 'stallion', v_score);
    update horsegpt.animals set claim_status = 'pending_verification' where id = p_animal and claim_status = 'unclaimed';
    return 'queued_stallion';
  end if;
  if not v_token_ok and v_score < v_auto then
    insert into horsegpt.lane1_admin_claim_queue (member_id, animal_id, reason, score)
    values (v_uid, p_animal, 'probabilistic', v_score);
    update horsegpt.animals set claim_status = 'pending_verification' where id = p_animal and claim_status = 'unclaimed';
    return 'queued_review';
  end if;
  update horsegpt.animals set owner_id = v_uid, claim_status = 'claimed'
   where id = p_animal and coalesce(claim_status, 'unclaimed') in ('unclaimed', 'pending_verification')
     and (owner_id is null or owner_id = v_uid);
  if not found then
    insert into horsegpt.lane1_admin_claim_queue (member_id, animal_id, reason, score)
    values (v_uid, p_animal, 'contested', v_score);
    return 'queued_contested';
  end if;
  update ident.things set claim_status = 'claimed', owner_user_id = v_uid
   where home_table = 'horsegpt.animals' and home_key = p_animal::text
     and (owner_user_id is null or owner_user_id = v_uid);
  if nullif(btrim(coalesce(p_barn_name, '')), '') is not null then
    insert into horsegpt.lane1_name_memory (member_id, barn_name, animal_id)
    values (v_uid, lower(btrim(p_barn_name)), p_animal)
    on conflict (member_id, barn_name) do nothing;
  end if;
  return 'claimed';
end $$;

create or replace function horsegpt.barnline_open_thread(p_other uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_id uuid; v_a uuid; v_b uuid; v_age text;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_other is null or p_other = v_uid then raise exception 'Pick another member' using errcode = '22023'; end if;
  if not exists (select 1 from horsegpt.accounts a where a.user_id = p_other) then
    raise exception 'Member not found' using errcode = '22023';
  end if;
  if exists (
    select 1 from horsegpt.blocks b
     where (b.blocker = v_uid and b.blocked = p_other) or (b.blocker = p_other and b.blocked = v_uid)
  ) then
    raise exception 'This chat is blocked' using errcode = '42501';
  end if;
  select a.age_group into v_age from horsegpt.accounts a where a.user_id = p_other;
  if v_age is not null and v_age <> '18_plus' and not exists (
    select 1 from horsegpt.safety_guardian_controls g
     where g.minor_id = p_other and g.guardian_id = v_uid and g.dm_locked = false
  ) then
    raise exception 'A guardian must allow messages for this rider' using errcode = '42501';
  end if;
  if v_uid < p_other then v_a := v_uid; v_b := p_other; else v_a := p_other; v_b := v_uid; end if;
  insert into horsegpt.barnline_threads (member_a, member_b) values (v_a, v_b)
  on conflict (member_a, member_b) do nothing;
  select t.id into v_id from horsegpt.barnline_threads t where t.member_a = v_a and t.member_b = v_b;
  return v_id;
end $$;

drop function if exists horsegpt.lane1_log_contact_consent(uuid, text, text, boolean, boolean, boolean, boolean);
create or replace function horsegpt.lane1_log_contact_consent(
  p_member uuid, p_business uuid, p_version text, p_ip_hash text,
  p_tcpa boolean, p_canspam boolean, p_opt_out boolean, p_no_resell boolean
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Consent must be logged by the server' using errcode = '42501';
  end if;
  if p_member is null then raise exception 'Member is required' using errcode = '22023'; end if;
  if p_ip_hash is null or char_length(p_ip_hash) < 32 or p_ip_hash = 'local' then
    raise exception 'Consent needs a hashed request address' using errcode = '22023';
  end if;
  insert into horsegpt_lockbox.crm_contact_consents (
    member_id, business_id, consent_version, ip_hash, tcpa_ok, canspam_ok, opt_out_ok, no_resell_ok
  ) values (p_member, p_business, p_version, p_ip_hash, p_tcpa, p_canspam, p_opt_out, p_no_resell)
  returning id into v_id;
  return v_id;
end $$;

revoke all on function horsegpt.lane1_follow_entity(uuid, text, uuid, boolean) from public, anon;
revoke all on function horsegpt.lane1_claim_bridge(uuid, uuid, text, text, text) from public, anon;
revoke all on function horsegpt.lane1_claim_horse(uuid, text, text) from public, anon;
revoke all on function horsegpt.barnline_open_thread(uuid) from public, anon;
revoke all on function horsegpt.lane1_log_contact_consent(uuid, uuid, text, text, boolean, boolean, boolean, boolean) from public, anon, authenticated;
grant execute on function horsegpt.lane1_follow_entity(uuid, text, uuid, boolean) to authenticated;
grant execute on function horsegpt.lane1_claim_bridge(uuid, uuid, text, text, text) to authenticated;
grant execute on function horsegpt.lane1_claim_horse(uuid, text, text) to authenticated;
grant execute on function horsegpt.barnline_open_thread(uuid) to authenticated;
grant execute on function horsegpt.lane1_log_contact_consent(uuid, uuid, text, text, boolean, boolean, boolean, boolean) to service_role;
