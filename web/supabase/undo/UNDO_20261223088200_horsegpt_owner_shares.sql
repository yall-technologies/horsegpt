-- Puts sales and share changes back as they were. A share change that lists a business can't be kept: it is removed, with nothing moved.
CREATE OR REPLACE FUNCTION horsegpt.tie_end(p_tie uuid, p_end date DEFAULT NULL::date)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare t horsegpt.animal_ties%rowtype;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into t from horsegpt.animal_ties where id = p_tie for update;
  if not found then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if t.role = 'owner' then raise exception 'HG_USE_TRANSFER: the owner tie ends through a transfer' using errcode = '42501'; end if;
  if not (horsegpt.can_manage_animal(t.animal_id) or t.party_user_id = (select auth.uid())
          or (t.party_profile_id is not null and horsegpt.owns_profile(t.party_profile_id))) then
    raise exception 'HG_NOT_ALLOWED' using errcode = '42501';
  end if;
  update horsegpt.animal_ties
     set status = case when status = 'pending' then 'declined' else 'ended' end,
         end_date = greatest(coalesce(p_end, current_date), coalesce(start_date, coalesce(p_end, current_date)))
   where id = p_tie;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.ownership_change_propose(p_animal uuid, p_lines jsonb, p_kind text DEFAULT 'share_sale'::text, p_date_of_sale date DEFAULT NULL::date, p_note text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_owner uuid; v_id uuid; v_sum numeric; v_joint int; v_n int; l jsonb;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select a.owner_id into v_owner from horsegpt.animals a where a.id = p_animal;
  if v_owner is null or v_owner <> v_me then raise exception 'HG_OWNER_ONLY: only the owner can change ownership' using errcode = '42501'; end if;
  if horsegpt.animal_frozen(p_animal) then
    raise exception 'HG_FROZEN: ownership cannot change while a dispute is open' using errcode = '42501';
  end if;
  if exists (select 1 from horsegpt.ownership_changes c where c.animal_id = p_animal and c.status = 'done' and c.decided_at > now() - interval '7 days')
     or exists (select 1 from horsegpt.animal_transfers x where x.animal_id = p_animal and x.status in ('accepted', 'approved')
                and x.decided_at > now() - interval '7 days') then
    raise exception 'HG_COOL_DOWN: wait 7 days after the last ownership change' using errcode = '22023';
  end if;
  if p_kind not in ('share_sale', 'sale', 'gift', 'estate', 'divorce', 'business_close', 'recovery') then
    raise exception 'HG_BAD_KIND' using errcode = '22023';
  end if;
  if p_kind = 'sale' and exists (select 1 from horsegpt.animal_liens n where n.animal_id = p_animal and n.released_on is null) then
    raise exception 'HG_LIEN: release the open lien before a sale' using errcode = '22023';
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) not between 1 and 20 then
    raise exception 'HG_BAD_LINES: list 1 to 20 owners' using errcode = '22023';
  end if;
  select count(distinct x ->> 'user_id'), coalesce(sum((x ->> 'share_pct')::numeric), 0),
         count(*) filter (where coalesce((x ->> 'joint_no_split')::boolean, false))
    into v_n, v_sum, v_joint from jsonb_array_elements(p_lines) x;
  if v_n <> jsonb_array_length(p_lines) then raise exception 'HG_BAD_LINES: each person once' using errcode = '22023'; end if;
  if not exists (select 1 from jsonb_array_elements(p_lines) x where x ->> 'user_id' = v_me::text) then
    raise exception 'HG_OWNER_STAYS: keep yourself on the list (use a transfer to hand the horse over)' using errcode = '22023';
  end if;
  if v_joint not in (0, v_n) then raise exception 'HG_BAD_LINES: all shares, or all joint with no split' using errcode = '22023'; end if;
  if v_joint = 0 and v_sum <> 100 then raise exception 'HG_SHARES_100: shares must add up to 100' using errcode = '22023'; end if;
  for l in select * from jsonb_array_elements(p_lines) loop
    if (l ->> 'user_id') is null or (l ->> 'user_id') !~ '^[0-9a-f-]{36}$' or not horsegpt.is_account((l ->> 'user_id')::uuid) then
      raise exception 'HG_NOT_FOUND: every owner must be a member (add others by name)' using errcode = '22023';
    end if;
    if v_joint = 0 and ((l ->> 'share_pct') is null or (l ->> 'share_pct')::numeric <= 0 or (l ->> 'share_pct')::numeric > 100) then
      raise exception 'HG_BAD_SHARE: each share is more than 0 and at most 100' using errcode = '22023';
    end if;
  end loop;
  insert into horsegpt.ownership_changes (animal_id, kind, date_of_sale, note, created_by)
  values (p_animal, p_kind, p_date_of_sale, nullif(left(btrim(coalesce(p_note, '')), 1000), ''), v_me)
  returning id into v_id;
  insert into horsegpt.ownership_change_lines (change_id, party_user_id, share_pct, joint_no_split, decision, decided_at)
  select v_id, (x ->> 'user_id')::uuid, case when v_joint = 0 then (x ->> 'share_pct')::numeric end, v_joint > 0,
         case when (x ->> 'user_id')::uuid = v_me then 'yes' end, case when (x ->> 'user_id')::uuid = v_me then now() end
  from jsonb_array_elements(p_lines) x;
  perform horsegpt.notify(ln.party_user_id, 'horses', 'ownership_change', 'A change to a horse''s owners needs your answer',
                          null, '/horses/' || p_animal, v_me, 'animal', p_animal)
  from horsegpt.ownership_change_lines ln where ln.change_id = v_id and ln.party_user_id <> v_me;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.ownership_change_answer(p_change uuid, p_yes boolean)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); c horsegpt.ownership_changes%rowtype; ln record; v_owner uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into c from horsegpt.ownership_changes where id = p_change for update;
  if not found or c.status <> 'waiting'
     or not exists (select 1 from horsegpt.ownership_change_lines l where l.change_id = p_change and l.party_user_id = v_me) then
    raise exception 'HG_NOT_PENDING: nothing to answer' using errcode = '22023';
  end if;
  if horsegpt.animal_frozen(c.animal_id) then raise exception 'HG_FROZEN' using errcode = '42501'; end if;
  update horsegpt.ownership_change_lines set decision = case when p_yes then 'yes' else 'no' end, decided_at = now()
   where change_id = p_change and party_user_id = v_me;
  if not p_yes then
    update horsegpt.ownership_changes set status = 'cancelled', decided_at = now() where id = p_change;
    return 'cancelled';
  end if;
  if exists (select 1 from horsegpt.ownership_change_lines l where l.change_id = p_change and l.must_sign
             and coalesce(l.decision, '') <> 'yes') then
    return 'waiting';
  end if;
  select a.owner_id into v_owner from horsegpt.animals a where a.id = c.animal_id;
  -- co-owners no longer on the list end today
  update horsegpt.animal_ties t set status = 'ended', end_date = greatest(current_date, coalesce(t.start_date, current_date)),
         share_pct = null, joint_no_split = false
   where t.animal_id = c.animal_id and t.role = 'co_owner' and t.status = 'active' and t.party_user_id is not null
     and not exists (select 1 from horsegpt.ownership_change_lines l where l.change_id = p_change and l.party_user_id = t.party_user_id);
  for ln in select * from horsegpt.ownership_change_lines l where l.change_id = p_change loop
    if ln.party_user_id = v_owner then
      update horsegpt.animal_ties t set share_pct = ln.share_pct, joint_no_split = ln.joint_no_split
       where t.animal_id = c.animal_id and t.role = 'owner' and t.party_user_id = v_owner and t.status = 'active';
    elsif exists (select 1 from horsegpt.animal_ties t where t.animal_id = c.animal_id and t.role = 'co_owner'
                  and t.party_user_id = ln.party_user_id and t.status = 'active') then
      update horsegpt.animal_ties t set share_pct = ln.share_pct, joint_no_split = ln.joint_no_split
       where t.animal_id = c.animal_id and t.role = 'co_owner' and t.party_user_id = ln.party_user_id and t.status = 'active';
    else
      insert into horsegpt.animal_ties (animal_id, party_user_id, role, permission, status, start_date, source, source_ref,
                                        created_by, responded_at, share_pct, joint_no_split)
      values (c.animal_id, ln.party_user_id, 'co_owner', 'edit', 'active', coalesce(c.date_of_sale, current_date), 'transfer',
              p_change::text, c.created_by, now(), ln.share_pct, ln.joint_no_split);
    end if;
  end loop;
  update horsegpt.ownership_changes set status = 'done', decided_at = now() where id = p_change;
  return 'done';
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.lease_offer(p_animal uuid, p_lessee uuid DEFAULT NULL::uuid, p_lessee_name text DEFAULT NULL::text, p_kind text DEFAULT 'show'::text, p_starts_on date DEFAULT NULL::date, p_ends_on date DEFAULT NULL::date, p_association text DEFAULT NULL::text, p_points_to text DEFAULT NULL::text, p_money_to text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_id uuid;
begin
  if not horsegpt.is_member() or not horsegpt.can_manage_animal(p_animal) then
    raise exception 'HG_NOT_ALLOWED: only the owner or managers offer a lease' using errcode = '42501';
  end if;
  if num_nonnulls(p_lessee, nullif(btrim(coalesce(p_lessee_name, '')), '')) <> 1 then
    raise exception 'HG_BAD_PARTY: a member or a name' using errcode = '22023';
  end if;
  if p_lessee is not null and not horsegpt.is_account(p_lessee) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if exists (select 1 from horsegpt.animal_leases l where l.animal_id = p_animal and l.status = 'active'
             and coalesce(l.association, '') = coalesce(p_association, '') and coalesce(l.kind, '') = coalesce(p_kind, 'show')) then
    raise exception 'HG_LEASE_ACTIVE: this horse already has that kind of lease' using errcode = '22023';
  end if;
  insert into horsegpt.animal_leases (animal_id, lessee_user_id, lessee_name, kind, association, starts_on, ends_on, points_to,
                                      money_to, status, created_by)
  values (p_animal, p_lessee, nullif(btrim(coalesce(p_lessee_name, '')), ''), coalesce(p_kind, 'show'), p_association,
          coalesce(p_starts_on, current_date), p_ends_on, p_points_to, p_money_to,
          case when p_lessee is null then 'active' else 'offered' end, (select auth.uid()))
  returning id into v_id;
  if p_lessee is not null then
    perform horsegpt.notify(p_lessee, 'horses', 'lease_offer', 'You were offered a lease', null, '/horses/' || p_animal,
                            (select auth.uid()), 'animal', p_animal);
  end if;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.animal_transfer_offer(p_animal uuid, p_to_user uuid DEFAULT NULL::uuid, p_sale_date date DEFAULT NULL::date, p_note text DEFAULT NULL::text)
 RETURNS TABLE(transfer_id uuid, code text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
declare v_me uuid := (select auth.uid()); v_id uuid; v_code text;
begin
  if not horsegpt.is_member() or not exists (select 1 from horsegpt.animals a where a.id = p_animal and a.owner_id = v_me) then
    raise exception 'HG_OWNER_ONLY: only the owner can hand over a horse' using errcode = '42501';
  end if;
  if p_to_user is not null and (p_to_user = v_me or not horsegpt.is_account(p_to_user)) then
    raise exception 'HG_NOT_FOUND: pick another member' using errcode = '22023';
  end if;
  insert into horsegpt.animal_transfers (animal_id, kind, from_user, to_user, sale_date, note, created_by)
  values (p_animal, 'offer', v_me, p_to_user, p_sale_date, left(p_note, 1000), v_me)
  returning id into v_id;
  if p_to_user is null then
    v_code := translate(encode(extensions.gen_random_bytes(12), 'base64'), '+/=', '-_');
    insert into horsegpt_lockbox.transfer_codes (transfer_id, code_hash)
    values (v_id, encode(extensions.digest(v_code, 'sha256'), 'hex'));
  end if;
  return query select v_id, v_code;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.animal_transfer_respond(p_transfer uuid, p_accept boolean, p_note text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); t horsegpt.animal_transfers%rowtype; v_owner uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into t from horsegpt.animal_transfers where id = p_transfer for update;
  if not found or t.status <> 'pending' then raise exception 'HG_NOT_PENDING: nothing to answer' using errcode = '22023'; end if;
  select a.owner_id into v_owner from horsegpt.animals a where a.id = t.animal_id;
  if (t.kind = 'offer' and t.to_user is distinct from v_me) or (t.kind = 'claim' and v_owner is distinct from v_me) then
    raise exception 'HG_NOT_ALLOWED: this request is not yours to answer' using errcode = '42501';
  end if;
  if t.kind = 'offer' and v_owner is distinct from t.from_user then
    update horsegpt.animal_transfers set status = 'cancelled', decided_at = now() where id = t.id;
    raise exception 'HG_STALE: the horse changed hands since this offer' using errcode = '22023';
  end if;
  update horsegpt.animal_transfers
     set status = case when p_accept then 'accepted' else 'declined' end, decided_by = v_me, decided_at = now(),
         decision_note = left(p_note, 500)
   where id = t.id;
  if p_accept then
    perform horsegpt._animal_do_transfer(t.animal_id, t.to_user, coalesce(t.sale_date, current_date), 'transfer:' || t.id);
  end if;
  return case when p_accept then 'accepted' else 'declined' end;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.animal_transfer_cancel(p_transfer uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  update horsegpt.animal_transfers set status = 'cancelled', decided_at = now()
   where id = p_transfer and status = 'pending' and created_by = (select auth.uid());
  if not found then raise exception 'HG_NOT_PENDING: nothing to cancel' using errcode = '22023'; end if;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.animal_claim_with_code(p_code text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); t horsegpt.animal_transfers%rowtype;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select tr.* into t from horsegpt_lockbox.transfer_codes c join horsegpt.animal_transfers tr on tr.id = c.transfer_id
   where c.code_hash = encode(extensions.digest(coalesce(p_code, ''), 'sha256'), 'hex') and c.used_at is null
   for update of tr;
  if not found or t.status <> 'pending' or t.kind <> 'offer' then
    raise exception 'HG_BAD_CODE: that code is used, cancelled or wrong' using errcode = '22023';
  end if;
  if not exists (select 1 from horsegpt.animals a where a.id = t.animal_id and a.owner_id = t.from_user) then
    raise exception 'HG_BAD_CODE: the horse changed hands since this code was made' using errcode = '22023';
  end if;
  if t.from_user = v_me then raise exception 'HG_ALREADY_OWNER: this horse is already yours' using errcode = '22023'; end if;
  update horsegpt_lockbox.transfer_codes set used_at = now() where transfer_id = t.id;
  update horsegpt.animal_transfers set to_user = v_me, status = 'accepted', decided_by = v_me, decided_at = now() where id = t.id;
  perform horsegpt._animal_do_transfer(t.animal_id, v_me, coalesce(t.sale_date, current_date), 'transfer:' || t.id);
  return t.animal_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt._animal_do_transfer(p_animal uuid, p_to uuid, p_date date, p_ref text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_old uuid; v_date date := coalesce(p_date, current_date);
begin
  select owner_id into v_old from horsegpt.animals where id = p_animal for update;
  if not found then raise exception 'HG_NOT_FOUND: horse not found' using errcode = '22023'; end if;
  if v_old = p_to then return; end if;
  if not exists (select 1 from horsegpt.accounts a where a.user_id = p_to and a.status = 'active') then
    raise exception 'HG_NOT_MEMBER: the new owner must be an active member' using errcode = '22023';
  end if;
  perform set_config('horsegpt.allow_transfer', 'on', true);
  perform set_config('horsegpt.change_source', 'transfer', true);
  perform set_config('horsegpt.change_ref', coalesce(p_ref, ''), true);
  update horsegpt.animals set owner_id = p_to, farm_id = null, photo_path = null, sale_status = 'not_for_sale' where id = p_animal;
  update horsegpt.animal_ties set status = 'ended', end_date = greatest(coalesce(start_date, v_date), v_date)
   where animal_id = p_animal and role = 'owner' and party_user_id = v_old and status = 'active';
  insert into horsegpt.animal_ties (animal_id, party_user_id, role, permission, status, start_date, source, source_ref, created_by, responded_at)
  values (p_animal, p_to, 'owner', 'manage', 'active', v_date, 'transfer', p_ref, p_to, now());
  perform set_config('horsegpt.allow_transfer', 'off', true);
  perform set_config('horsegpt.change_source', '', true);
  perform set_config('horsegpt.change_ref', '', true);
end $function$;

drop trigger animals_owner_change_over on horsegpt.animals;
drop trigger profiles_owner_change_page_gone on horsegpt.profiles;
drop policy animal_transfers_co_owner_select on horsegpt.animal_transfers;
delete from horsegpt.setting_definitions where key in ('sale_needs_co_owners', 'owner_change_wait_days', 'horse_owners_max', 'owner_one_share_only');
delete from horsegpt.system_settings where key in ('sale_needs_co_owners', 'owner_change_wait_days', 'horse_owners_max', 'owner_one_share_only');
drop function horsegpt.member_by_number(bigint), horsegpt.admin_end_share(uuid, text), horsegpt.admin_member_shares(uuid), horsegpt.owner_left(uuid);
drop function horsegpt.sale_answers(uuid), horsegpt.signs_sale(uuid, uuid, uuid), horsegpt.sale_finish(uuid),
  horsegpt.sale_signers(uuid, uuid, uuid), horsegpt.share_signer(uuid, uuid),
  horsegpt.sale_asks_co_owners(), horsegpt.one_share_each(), horsegpt.change_shares(uuid),
  horsegpt.owner_change_waits(uuid), horsegpt.owner_change_over(), horsegpt.owner_change_page_gone();
delete from horsegpt.ownership_changes c where c.status = 'waiting'
  and exists (select 1 from horsegpt.ownership_change_lines l where l.change_id = c.id and (l.party_profile_id is not null or l.other_shares <> '[]'::jsonb));
delete from horsegpt.ownership_change_lines where party_profile_id is not null or other_shares <> '[]'::jsonb;
drop index horsegpt.ownership_change_lines_profile_idx;
alter table horsegpt.ownership_change_lines drop column party_profile_id, drop column other_shares;
alter table horsegpt.animal_transfers drop column buyer_yes_at, drop column owners_yes;

