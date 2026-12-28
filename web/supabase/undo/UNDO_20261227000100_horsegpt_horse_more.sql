-- Takes back 20261227000100_horsegpt_horse_more.sql. Sales, appeals and cards work as they did before it.
CREATE OR REPLACE FUNCTION horsegpt.records_appeal_claim(p_fix uuid, p_reason text, p_link text DEFAULT NULL::text, p_evidence uuid[] DEFAULT '{}'::uuid[])
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); f horsegpt.data_fixes%rowtype; v_animal uuid; v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into f from horsegpt.data_fixes where id = p_fix;
  if not found then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  v_animal := horsegpt.data_fix_animal(f.target_kind, f.target_id);
  if not (f.reporter = v_me or (v_animal is not null and horsegpt.can_manage_animal(v_animal))) then
    raise exception 'HG_NOT_ALLOWED: only the person who filed it or the horse''s manager can appeal' using errcode = '42501';
  end if;
  if f.status not in ('accepted', 'rejected', 'done') or f.reviewed_at is null then
    raise exception 'HG_NOT_DECIDED: appeal after the decision' using errcode = '22023';
  end if;
  if f.reviewed_at < now() - interval '10 days' then
    raise exception 'HG_TOO_LATE: appeals are open for 10 days after the decision' using errcode = '22023';
  end if;
  if f.appeal_of is not null or exists (select 1 from horsegpt.data_fixes a where a.appeal_of = p_fix) then
    raise exception 'HG_ONE_APPEAL: this claim was already appealed' using errcode = '23505';
  end if;
  if exists (select 1 from horsegpt.record_reputation r where r.user_id = v_me and r.appeal_banned_until > now()) then
    raise exception 'HG_APPEAL_PAUSED: appeals are paused on your account for now' using errcode = '42501';
  end if;
  if nullif(btrim(coalesce(p_reason, '')), '') is null then
    raise exception 'HG_REASON: say what was wrong with the decision' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(coalesce(p_evidence, '{}')) e(id)
             where not exists (select 1 from horsegpt.uploads u where u.id = e.id and u.owner_id = v_me)) then
    raise exception 'HG_BAD_EVIDENCE: attach your own uploads' using errcode = '22023';
  end if;
  insert into horsegpt.data_fixes (reporter, target_kind, target_id, kind, field, suggested_value, other_target_id, label,
                                   current_value, reason, link, evidence, appeal_of, trust_level)
  values (v_me, f.target_kind, f.target_id, f.kind, f.field, f.suggested_value, f.other_target_id, f.label, f.current_value,
          left(btrim(p_reason), 280), p_link, coalesce(p_evidence, '{}'), p_fix,
          case when cardinality(coalesce(p_evidence, '{}')) > 0 or p_link is not null then 4 else 5 end)
  returning id into v_id;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.signs_sale(p_animal uuid, p_seller uuid, p_buyer uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from horsegpt.sale_signers(p_animal, p_seller, p_buyer) s(signer) where s.signer = (select auth.uid()));
$function$;

CREATE OR REPLACE FUNCTION horsegpt.sale_answers(p_transfer uuid)
 RETURNS TABLE(signer uuid, party_profile_id uuid, share_pct numeric, said_yes boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select horsegpt.share_signer(t.party_profile_id, t.party_user_id), t.party_profile_id, t.share_pct,
         horsegpt.share_signer(t.party_profile_id, t.party_user_id) = any (x.owners_yes || x.from_user)
  from horsegpt.animal_transfers x
  join horsegpt.animal_ties t on t.animal_id = x.animal_id and t.role = 'co_owner' and t.status = 'active' and t.party_name is null
  where horsegpt.sale_asks_co_owners() and x.id = p_transfer and (x.kind = 'offer' or x.buyer_yes_at is not null) and x.status = 'pending'
    and ((select auth.uid()) in (x.from_user, x.to_user) or horsegpt.can_manage_animal(x.animal_id)
         or horsegpt.signs_sale(x.animal_id, x.from_user, x.to_user) or horsegpt.is_admin());
$function$;

CREATE OR REPLACE FUNCTION horsegpt.sale_finish(p_transfer uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare t horsegpt.animal_transfers%rowtype; v_day date;
begin
  select * into t from horsegpt.animal_transfers where id = p_transfer for update;
  if t.status <> 'pending' then return t.status; end if;
  if (select a.owner_id from horsegpt.animals a where a.id = t.animal_id) is distinct from t.from_user then
    update horsegpt.animal_transfers set status = 'cancelled', decided_at = now() where id = t.id;
    return 'cancelled';
  end if;
  -- A buyer whose account was closed since their yes can't take the horse, so this sale is over.
  if t.buyer_yes_at is not null and not coalesce(horsegpt.account_active(t.to_user), false) then
    update horsegpt.animal_transfers set status = 'cancelled', decided_at = now() where id = t.id;
    perform horsegpt.notify(t.from_user, 'horses', 'sale_off', 'A sale you sent is off: the buyer''s account is closed', null, '/needs-you', (select auth.uid()), 'animal', t.animal_id);
    return 'cancelled';
  end if;
  if t.buyer_yes_at is null
     or exists (select 1 from horsegpt.sale_signers(t.animal_id, t.from_user, t.to_user) s(signer) where s.signer <> all (t.owners_yes)) then
    return 'waiting';
  end if;
  v_day := coalesce(t.sale_date, current_date);
  update horsegpt.animal_transfers set status = 'accepted', decided_by = (select auth.uid()), decided_at = now() where id = t.id;
  update horsegpt.animal_ties set status = 'ended', end_date = greatest(coalesce(start_date, v_day), v_day)
   where animal_id = t.animal_id and role = 'co_owner' and status = 'active';
  perform horsegpt._animal_do_transfer(t.animal_id, t.to_user, v_day, 'transfer:' || t.id);
  return 'accepted';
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
  perform horsegpt.notify(s.signer, 'horses', 'sale_to_sign', 'A horse you own part of is being sold. It needs your answer', null, '/needs-you', v_me, 'animal', p_animal)
  from horsegpt.sale_signers(p_animal, v_me, p_to_user) s(signer);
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
  if (t.kind = 'offer' or t.buyer_yes_at is not null) and v_owner = t.from_user and t.to_user is distinct from v_me
     and exists (select 1 from horsegpt.sale_signers(t.animal_id, t.from_user, t.to_user) s(signer) where s.signer = v_me) then
    if not coalesce(p_accept, false) then
      update horsegpt.animal_transfers set status = 'declined', decided_by = v_me, decided_at = now(), decision_note = left(p_note, 500) where id = t.id;
      return 'declined';
    end if;
    update horsegpt.animal_transfers set owners_yes = array(select distinct unnest(owners_yes || v_me)) where id = t.id;
    return horsegpt.sale_finish(t.id);
  end if;
  if (t.kind = 'offer' and t.to_user is distinct from v_me) or (t.kind = 'claim' and v_owner is distinct from v_me) then
    raise exception 'HG_NOT_ALLOWED: this request is not yours to answer' using errcode = '42501';
  end if;
  if t.kind = 'offer' and v_owner is distinct from t.from_user then
    update horsegpt.animal_transfers set status = 'cancelled', decided_at = now() where id = t.id;
    raise exception 'HG_STALE: the horse changed hands since this offer' using errcode = '22023';
  end if;
  if t.kind = 'offer' and p_accept then
    update horsegpt.animal_transfers set buyer_yes_at = now(), decision_note = left(p_note, 500) where id = t.id;
    return horsegpt.sale_finish(t.id);
  end if;
  if p_accept then
    -- The owner says a claim is right. That hands the horse over like a sale does, so the co-owners are asked as well.
    if t.buyer_yes_at is null then
      perform horsegpt.notify(s.signer, 'horses', 'sale_to_sign', 'A horse you own part of is being handed over. It needs your answer', null, '/needs-you', v_me, 'animal', t.animal_id)
      from horsegpt.sale_signers(t.animal_id, v_me, t.to_user) s(signer);
    end if;
    update horsegpt.animal_transfers set from_user = v_me, buyer_yes_at = coalesce(buyer_yes_at, now()), decision_note = left(p_note, 500) where id = t.id;
    return horsegpt.sale_finish(t.id);
  end if;
  update horsegpt.animal_transfers set status = 'declined', decided_by = v_me, decided_at = now(), decision_note = left(p_note, 500) where id = t.id;
  return 'declined';
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.animals_log_history()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  o jsonb := to_jsonb(old); n jsonb := to_jsonb(new); k text;
  v_src text := coalesce(nullif(current_setting('horsegpt.change_source', true), ''), 'user');
  v_ref text := nullif(current_setting('horsegpt.change_ref', true), '');
begin
  if v_src not in ('user', 'registry', 'upload', 'web', 'producer', 'admin', 'transfer') then v_src := 'user'; end if;
  foreach k in array array['name', 'barn_name', 'species', 'breed', 'sex', 'color', 'foal_year', 'foaled_on', 'sire', 'dam',
    'markings', 'registry_ref', 'lives_at_text', 'lives_at_profile_id', 'jobs', 'sale_status', 'visibility', 'owner_id',
    'unnamed', 'farm_id', 'photo_path', 'hidden_at'] loop
    if o -> k is distinct from n -> k then
      insert into horsegpt.horse_revisions (animal_id, field, old_value, new_value, source, source_ref, changed_by)
      values (new.id, k, o ->> k, n ->> k, v_src, v_ref, (select auth.uid()));
    end if;
  end loop;
  return null;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.people_log()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_action text; v_old jsonb; v_new jsonb;
begin
  v_new := to_jsonb(new);
  if tg_op = 'UPDATE' then v_old := to_jsonb(old); end if;
  if tg_table_name = 'animal_ties' then
    v_action := case when tg_op = 'INSERT' then 'tie_added'
                     when new.status is distinct from old.status then 'tie_' || new.status
                     when new.share_pct is distinct from old.share_pct or new.joint_no_split is distinct from old.joint_no_split then 'share_changed'
                     when new.is_primary is distinct from old.is_primary then 'primary_changed'
                     when new.party_user_id is distinct from old.party_user_id then 'tie_claimed'
                     else 'tie_changed' end;
    v_new := v_new - 'created_by'; v_old := v_old - 'created_by';
  elsif tg_table_name = 'ownership_changes' then
    v_action := case when tg_op = 'INSERT' then 'ownership_proposed' else 'ownership_' || new.status end;
  elsif tg_table_name = 'animal_leases' then
    v_action := case when tg_op = 'INSERT' then 'lease_offered' else 'lease_' || new.status end;
  elsif tg_table_name = 'animal_liens' then
    v_action := case when tg_op = 'INSERT' then 'lien_added' when new.released_on is not null and old.released_on is null then 'lien_released' else 'lien_changed' end;
  elsif tg_table_name = 'animal_disputes' then
    v_action := case when tg_op = 'INSERT' then 'dispute_opened' else 'dispute_' || new.status end;
  end if;
  if tg_op = 'UPDATE' and v_old = v_new then return null; end if;
  insert into horsegpt.people_history (animal_id, actor, action, ref_id, before, after)
  values (new.animal_id, (select auth.uid()), v_action, new.id, v_old, v_new);
  return null;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.tell_transfer_waiting()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
end $function$;

drop function if exists horsegpt.sale_horses_asked();
drop function if exists horsegpt.sale_parent_said(uuid, boolean);
drop function if exists horsegpt.sale_parent_yes(uuid, uuid, uuid);
drop function if exists horsegpt.acting_user();
drop table if exists horsegpt_lockbox.sale_parent_answers;
drop function if exists horsegpt.sale_parents(uuid, uuid);
drop function if exists horsegpt.horse_card_pedigree(text);
delete from horsegpt.setting_definitions where key in ('horse_named_pages_on', 'horse_week_on', 'horse_week_days', 'claim_appeal_days', 'horse_sale_needs_parent');
delete from horsegpt.system_settings where key in ('horse_named_pages_on', 'horse_week_on', 'horse_week_days', 'claim_appeal_days', 'horse_sale_needs_parent');
