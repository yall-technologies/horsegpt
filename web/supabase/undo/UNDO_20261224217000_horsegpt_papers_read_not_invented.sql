-- Undo of 20261224217000: puts the earlier rules back. Changes no member record; only the register of links.
drop trigger if exists animals_stallion_bookings_close on horsegpt.animals;
drop trigger if exists stallion_details_bookings_guard on horsegpt.stallion_details;
drop function if exists horsegpt.stallion_bookings_close();
drop function if exists horsegpt.stallion_bookings_guard();
grant execute on function horsegpt.lane3_coggins_cascade(uuid) to authenticated;
grant execute on function horsegpt.lane3_brand_cascade(uuid) to authenticated;

CREATE OR REPLACE FUNCTION horsegpt.lane3_registration_cascade(p_animal uuid)
 RETURNS text[]
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid := (select auth.uid());
  v_targets text[] := array['stablebook','papertrail','stallionrow','herdbook','brandbook'];
  v_doc uuid := gen_random_uuid();
begin
  if v_uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if not exists (select 1 from horsegpt.animals a where a.id = p_animal and a.owner_id = v_uid) then
    raise exception 'Only the owner can cascade registration papers' using errcode = '42501';
  end if;
  if exists (
    select 1 from horsegpt.lane3_cascade_log
     where owner_id = v_uid and cascade_kind = 'registration' and animal_id = p_animal
  ) then
    return v_targets;
  end if;
  insert into horsegpt.stablebook_profiles (owner_id, animal_id, registered_name, barn_name, registry_locked, status)
  select v_uid, a.id, a.name, a.barn_name, true, 'active' from horsegpt.animals a
   where a.id = p_animal
     and not exists (select 1 from horsegpt.stablebook_profiles p where p.owner_id = v_uid and p.animal_id = p_animal);
  insert into horsegpt.papertrail_upload_fields (owner_id, animal_id, field_key, page, box, quote, status)
  select v_uid, p_animal, 'registered_name', 1, 'name', a.name, 'mapped'
    from horsegpt.animals a
   where a.id = p_animal
     and not exists (
       select 1 from horsegpt.papertrail_upload_fields f
        where f.owner_id = v_uid and f.animal_id = p_animal and f.field_key = 'registered_name'
     );
  insert into ident.things (thing_uuid, entity_type, kind, home_table, home_key, claim_status, owner_user_id)
  values (v_doc, 'document_artifact', 'registration', 'horsegpt.papertrail_upload_fields', v_doc::text, 'claimed', v_uid)
  on conflict (thing_uuid) do nothing;
  insert into core.graph_edges (from_uuid, from_type, relation_type, to_uuid, to_type, provenance_kind, visibility_scope)
  select v_doc, 'document_artifact', 'documents', p_animal, 'animal', 'given', 'members'
   where not exists (
     select 1 from core.graph_edges e
      where e.relation_type = 'documents' and e.to_uuid = p_animal and e.is_active and e.valid_to is null
   );
  insert into horsegpt.stallionrow_public_pages (owner_id, stallion_id, public_slug, summary, status)
  select v_uid, p_animal, 'reg-' || p_animal::text, a.name, 'listed'
    from horsegpt.animals a
   where a.id = p_animal
     and not exists (select 1 from horsegpt.stallionrow_public_pages s where s.public_slug = 'reg-' || p_animal::text);
  insert into horsegpt.herdbook_animals (owner_id, animal_id, herd_label, status)
  select v_uid, p_animal, a.name, 'active' from horsegpt.animals a
   where a.id = p_animal
     and not exists (select 1 from horsegpt.herdbook_animals h where h.owner_id = v_uid and h.animal_id = p_animal);
  insert into horsegpt.brandbook_marks (owner_id, animal_id, brand_label, status)
  select v_uid, p_animal, coalesce(a.name, 'Mark'), 'recorded'
    from horsegpt.animals a
   where a.id = p_animal
     and not exists (
       select 1 from horsegpt.brandbook_marks b where b.owner_id = v_uid and b.animal_id = p_animal
     );
  update horsegpt.brandbook_marks
     set status = 'recorded'
   where owner_id = v_uid and animal_id = p_animal and status = 'recorded';
  perform horsegpt.lane3_emit_cascade(v_uid, p_animal, 'registration', v_targets);
  insert into horsegpt.lane3_cascade_log (owner_id, cascade_kind, animal_id, targets)
  values (v_uid, 'registration', p_animal, v_targets)
  on conflict (owner_id, cascade_kind, animal_id) do nothing;
  return v_targets;
end $function$
;

CREATE OR REPLACE FUNCTION horsegpt.lane4_settle_marketplace_sale(p_order uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare o horsegpt.tradingpost_orders%rowtype;
declare v_paper uuid;
declare v_entry uuid;
declare v_uid uuid := (select auth.uid());
declare v_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
begin
  select * into o from horsegpt.tradingpost_orders where id = p_order for update;
  if o.id is null then
    raise exception 'HG_NOT_FOUND: order' using errcode = '22023';
  end if;
  if v_uid is not null and v_uid is distinct from o.seller_id and not horsegpt.is_admin() then
    raise exception 'HG_FORBIDDEN: settle' using errcode = '42501';
  end if;
  if v_uid is null and v_role is distinct from 'service_role' and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    raise exception 'HG_FORBIDDEN: settle' using errcode = '42501';
  end if;
  if o.status = 'settled' then
    select id into v_entry from horsegpt.barnledger_entries where source_order_id = p_order;
    select id into v_paper from horsegpt.dealpapers where order_id = p_order;
    return jsonb_build_object(
      'order_id', p_order, 'barnledger_entry', v_entry, 'dealpaper_id', v_paper,
      'seller_payout_held', true, 'idempotent', true
    );
  end if;
  if o.status is distinct from 'paid' then
    raise exception 'HG_NOT_PAID: only a paid order can be settled' using errcode = '22023';
  end if;
  update horsegpt.tradingpost_orders set status = 'settled' where id = p_order and status = 'paid';
  insert into horsegpt.pay_accounts (owner_id, kind, onboarding_gate, payouts_held)
  values (o.seller_id, 'seller', 1, true)
  on conflict (owner_id, kind) do nothing;
  perform horsegpt.lane4_post_ledger(p_order, 'cash:buyer', 'payable:seller', o.amount_cents);
  insert into horsegpt.barnledger_entries (owner_id, horse_uuid, category_key, amount_cents, occurred_on, source_order_id, memo)
  values (o.seller_id, o.horse_uuid, 'sale', o.amount_cents, current_date, p_order, 'TradingPost settled sale')
  on conflict do nothing
  returning id into v_entry;
  perform horsegpt.lane4_accrue_tiers(p_order, o.buyer_id, o.amount_cents);
  perform horsegpt.lane4_accrue_tiers(p_order, o.seller_id, o.amount_cents);
  perform horsegpt.lane4_enqueue_outbox(
    'marketplace_order_settled',
    'settle-' || p_order::text,
    jsonb_build_object('order_id', p_order, 'buyer_id', o.buyer_id, 'seller_id', o.seller_id, 'gross_cents', o.amount_cents)
  );
  perform horsegpt.lane4_enqueue_outbox(
    'sale_paid',
    'sale-' || p_order::text,
    jsonb_build_object('order_id', p_order, 'gross_cents', o.amount_cents, 'item_kind', 'marketplace')
  );
  insert into horsegpt.dealpapers (owner_id, counterparty_id, horse_uuid, kind, status, signed_at, order_id)
  values (o.seller_id, o.buyer_id, o.horse_uuid, 'bill_of_sale', 'signed', now(), p_order)
  on conflict do nothing
  returning id into v_paper;
  if o.horse_uuid is not null then
    update core.graph_edges
       set valid_to = now(), is_active = false
     where from_uuid = o.horse_uuid
       and relation_type = 'owned_by'
       and is_active
       and valid_to is null;
    insert into core.graph_edges (
      from_uuid, from_type, relation_type, to_uuid, to_type, valid_from, provenance_kind, visibility_scope, metadata
    ) values (
      o.horse_uuid, 'animal', 'owned_by', o.buyer_id, 'person', now(), 'verified', 'members',
      jsonb_build_object('share_bps', 10000, 'source', 'tradingpost_settle')
    )
    on conflict do nothing;
  end if;
  return jsonb_build_object(
    'order_id', p_order,
    'barnledger_entry', v_entry,
    'dealpaper_id', v_paper,
    'seller_payout_held', true,
    'idempotent', false
  );
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.gate_coggins(p_event uuid)
 RETURNS TABLE(entry_id uuid, tested_on date, expires_on date, result text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select en.id,
         c.occurred_on,
         coalesce(c.expires_on, c.next_due_on, (c.occurred_on + interval '12 months')::date),
         nullif(left(coalesce(c.details->>'result', ''), 20), '')
  from horsegpt.entries en
  cross join lateral (
    select r.occurred_on, r.expires_on, r.next_due_on, r.details
    from horsegpt.care_records r
    where r.animal_id = en.animal_id and r.kind = 'coggins'
    order by r.occurred_on desc, r.created_at desc
    limit 1
  ) c
  where en.event_id = p_event and en.animal_id is not null
    and en.status not in ('scratched', 'cancelled')
    and horsegpt.can_staff_event(p_event)
$function$
;
update core.graph_pathways set skip_result = 'positive|pending|suspect|inconclusive', updated_at = now() where pathway_key = 'vetvault_certifies';
select core.sync_table('care_records', false);
