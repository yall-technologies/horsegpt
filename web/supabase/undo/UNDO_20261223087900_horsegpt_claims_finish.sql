-- Undoes 20261223087900. Setup claims go to the list no screen shows again, and a member can claim one page. Pages already given stay.
CREATE OR REPLACE FUNCTION horsegpt.link_claim_give(p_member uuid, p_thing uuid, p_inviter uuid, p_intent text, p_campaign text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare t ident.things%rowtype; v_id uuid;
begin
  if not horsegpt.account_active(p_member) then
    raise exception 'HG_NOT_MEMBER: Only an active member can hold a page' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('link_claims:' || p_member::text, 0));
  select * into t from ident.things where thing_uuid = p_thing for update;
  if t.home_table = 'horsegpt.animals' then perform 1 from horsegpt.animals where id::text = t.home_key for update;
  elsif t.home_table = 'horsegpt.profiles' then perform 1 from horsegpt.profiles where id::text = t.home_key for update;
  elsif t.home_table = 'horsegpt.horsepages_listings' then perform 1 from horsegpt.horsepages_listings where id::text = t.home_key for update;
  end if;
  if t.thing_uuid is null or not horsegpt.claimable_page(p_thing) then
    raise exception 'HG_CLAIM_CLOSED: This page is not open to claim' using errcode = '42501';
  end if;
  v_id := horsegpt.promote_ident_to_yalls_id(p_member, p_thing, p_inviter, null, null, null, null, p_intent, p_campaign);
  -- The same member can be given a page back. The newest claim is the one that uses up older links.
  update horsegpt.profile_claim_binds set claimed_at = now() where id = v_id;
  if t.home_table = 'horsegpt.animals' then
    perform horsegpt._animal_do_transfer(t.home_key::uuid, p_member, current_date, 'claim:' || v_id);
    update horsegpt.animals set claim_status = 'claimed' where id::text = t.home_key;
  elsif t.home_table = 'horsegpt.profiles' then
    perform set_config('horsegpt.allow_page_admin', 'on', true);
    perform set_config('horsegpt.change_reason', 'claim approved', true);
    update horsegpt.profiles set owner_id = p_member, claim_status = 'claimed' where id::text = t.home_key;
    perform set_config('horsegpt.change_reason', '', true);
    perform set_config('horsegpt.allow_page_admin', 'off', true);
  elsif t.home_table = 'horsegpt.horsepages_listings' then
    update horsegpt.horsepages_listings set owner_id = p_member, claim_status = 'claimed' where id::text = t.home_key;
  end if;
  update ident.things set claim_status = 'claimed', owner_user_id = p_member where thing_uuid = p_thing;
  return v_id;
end $function$;
CREATE OR REPLACE FUNCTION horsegpt.lane1_claim_bridge(p_entity uuid, p_inviter uuid, p_intent text, p_campaign text, p_token text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid := (select auth.uid()); v_thing uuid; v_link record; v_match boolean; v_minor boolean; v_mine uuid;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.account_active(v_uid) then
    raise exception 'HG_NOT_MEMBER: Only an active member can claim a page' using errcode = '42501';
  end if;
  v_thing := horsegpt.graph_resolve_uuid(p_entity);
  select b.id into v_mine from horsegpt.profile_claim_binds b join ident.things t on t.thing_uuid = b.target_entity_uuid
   where b.member_id = v_uid and b.target_entity_uuid = v_thing and t.owner_user_id = v_uid;
  if v_mine is not null then return v_mine; end if;
  if not horsegpt.claimable_page(v_thing) then
    raise exception 'HG_CLAIM_CLOSED: This page is not open to claim' using errcode = '42501';
  end if;
  if exists (
    select 1 from ident.things t join horsegpt.animals a on a.id::text = t.home_key
     where t.thing_uuid = v_thing and t.home_table = 'horsegpt.animals' and a.sex = 'stallion'
  ) then
    raise exception 'Stallion claims go to the admin review queue' using errcode = '42501';
  end if;
  select * into v_link from horsegpt.page_link(p_token, v_thing);
  select exists (
    select 1 from ident.things t
     where t.thing_uuid = v_thing and t.home_table = 'horsegpt.animals'
       and horsegpt.lane1_horse_score(t.home_key::uuid) >= horsegpt.setting_int('match_auto_link_min', 95)
  ) into v_match;
  select t.is_minor into v_minor from ident.things t where t.thing_uuid = v_thing;
  if v_match or (coalesce(v_link.by_staff, false) and not v_minor) then
    return horsegpt.link_claim_give(v_uid, v_thing, v_link.inviter, v_link.intent, v_link.campaign);
  end if;
  if v_link.by_staff is null then
    raise exception 'HG_CLAIM_LINK: This link can''t claim this page. Ask the person who sent it for a new one.' using errcode = '42501';
  end if;
  perform horsegpt.link_claim_ask(v_uid, v_thing, v_link.inviter);
  return null;
end $function$;
CREATE OR REPLACE FUNCTION horsegpt.lane1_claim_horse(p_animal uuid, p_barn_name text, p_token text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
end $function$;
CREATE OR REPLACE FUNCTION horsegpt.admin_decide_link_claim(p_claim uuid, p_approve boolean, p_note text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare c horsegpt.link_claims%rowtype; v_me uuid := (select auth.uid()); v_note text := nullif(left(btrim(coalesce(p_note, '')), 500), '');
begin
  if not horsegpt.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  -- Two staff deciding two claims on one page go one after the other.
  perform pg_advisory_xact_lock(hashtextextended('link_claim_page:' || l.thing_uuid::text, 0)) from horsegpt.link_claims l where l.id = p_claim;
  select * into c from horsegpt.link_claims where id = p_claim for update;
  if not found or c.status <> 'pending' then raise exception 'HG_NOT_OPEN: this claim is already decided' using errcode = '22023'; end if;
  if c.claimant = v_me then raise exception 'HG_OWN_CLAIM: Another admin has to decide your own claim' using errcode = '42501'; end if;
  if p_approve and exists (select 1 from horsegpt.profile_claim_binds b where b.member_id = c.claimant and b.target_entity_uuid <> c.thing_uuid) then
    raise exception 'HG_HAS_PAGE: This member already claimed another page' using errcode = '22023';
  end if;
  if p_approve then
    perform horsegpt.link_claim_give(c.claimant, c.thing_uuid, c.invited_by, 'friend_invite', null);
    update horsegpt.link_claims set status = 'rejected', decided_by = v_me, decided_at = now(), decision_note = 'Another claim on this page was approved'
     where thing_uuid = c.thing_uuid and status = 'pending' and id <> c.id;
  end if;
  update horsegpt.link_claims set status = case when p_approve then 'approved' else 'rejected' end,
         decided_by = v_me, decided_at = now(), decision_note = v_note where id = c.id;
  perform horsegpt.notify(c.claimant, 'account', case when p_approve then 'claim_approved' else 'claim_rejected' end,
    case when p_approve then 'Your page claim was approved' else 'Your page claim was not approved' end, v_note, null, v_me, 'link_claim', c.id);
end $function$;
