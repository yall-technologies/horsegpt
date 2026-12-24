-- Evidence pack for a disputed card charge (SAAS-187). A dispute row learns what was bought, by whom, and the reply-by date;
-- one admin function gathers what our records show about that sale. It reads facts only and never sends anything to Stripe.
-- Undo: supabase/undo/UNDO_20261224201000_horsegpt_dispute_pack.sql

alter table horsegpt.refunds
  add column if not exists purchase_kind text check (purchase_kind in ('plan', 'ticket', 'learn_item', 'learn_membership')),
  add column if not exists purchase_id uuid,
  add column if not exists charge_ref text check (char_length(charge_ref) <= 100),
  add column if not exists respond_by timestamptz;

-- Saves one Stripe dispute with the sale it is about. p_sale_ref is the Learn sale (a checkout or an invoice id) when the
-- server already looked it up. A dispute that matches no sale is kept too, with no buyer.
create or replace function horsegpt.svc_dispute_save(p_dispute jsonb, p_sale_ref text default null)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  v_charge text := p_dispute ->> 'charge';
  v_intent text := p_dispute ->> 'payment_intent';
  v_status text := case when p_dispute ->> 'status' in ('needs_response', 'under_review', 'won', 'lost') then p_dispute ->> 'status' else 'needs_response' end;
  v_kind text; v_id uuid; v_buyer uuid; v_invoice uuid;
begin
  if p_dispute ->> 'id' is null or coalesce((p_dispute ->> 'amount')::int, 0) < 1 then return 'refused'; end if;
  select 'plan', i.id, i.account_id, i.id into v_kind, v_id, v_buyer, v_invoice from horsegpt.invoices i
   where i.stripe_charge_id = v_charge or i.stripe_payment_intent_id = v_intent limit 1;
  if v_id is null then
    select 'ticket', t.id, t.buyer_id into v_kind, v_id, v_buyer from horsegpt.event_ticket_orders t where t.payment_intent = v_intent limit 1;
  end if;
  if v_id is null then
    select 'learn_item', b.id, b.buyer_id into v_kind, v_id, v_buyer from horsegpt.learn_purchases b
     where b.stripe_payment_intent = v_intent or b.stripe_session_id = p_sale_ref limit 1;
  end if;
  if v_id is null then
    select 'learn_membership', m.id, m.member_id into v_kind, v_id, v_buyer
      from horsegpt.creator_earnings e join horsegpt.learn_memberships m on m.id = e.membership_id
     where e.entry_kind = 'sale' and e.stripe_ref = 'sale:' || p_sale_ref limit 1;
  end if;
  insert into horsegpt.refunds as r (kind, stripe_ref, amount_cents, currency, status, reason, account_id, invoice_id,
                                     purchase_kind, purchase_id, charge_ref, respond_by)
  values ('chargeback', p_dispute ->> 'id', (p_dispute ->> 'amount')::int, coalesce(p_dispute ->> 'currency', 'usd'), v_status,
          left(p_dispute ->> 'reason', 500), v_buyer, v_invoice, v_kind, v_id, v_charge,
          to_timestamp((p_dispute #>> '{evidence_details,due_by}')::bigint))
  on conflict (stripe_ref) do update set
    status = excluded.status, account_id = coalesce(r.account_id, excluded.account_id), invoice_id = coalesce(r.invoice_id, excluded.invoice_id),
    purchase_kind = coalesce(excluded.purchase_kind, r.purchase_kind), purchase_id = coalesce(excluded.purchase_id, r.purchase_id),
    charge_ref = excluded.charge_ref, respond_by = coalesce(excluded.respond_by, r.respond_by);
  return coalesce(v_kind, 'unmatched');
end $$;

create or replace function horsegpt.admin_disputes(p_limit integer default 100)
returns table (id uuid, stripe_ref text, amount_cents integer, currency text, status text, reason text, respond_by timestamptz,
               opened_at timestamptz, purchase_kind text, buyer_name text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can see this' using errcode = '42501'; end if;
  return query
    select r.id, r.stripe_ref, r.amount_cents, r.currency, r.status, r.reason, r.respond_by, r.created_at, r.purchase_kind,
           a.first_name || ' ' || a.last_name
      from horsegpt.refunds r left join horsegpt.accounts a on a.user_id = r.account_id
     where r.kind = 'chargeback'
     order by (r.status = 'needs_response') desc, r.respond_by nulls last, r.created_at desc
     limit greatest(1, least(coalesce(p_limit, 100), 500));
end $$;

-- What our records show about one disputed sale. Every look is written to the audit log. Never includes chats, notes or messages.
create or replace function horsegpt.admin_dispute_pack(p_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  r horsegpt.refunds%rowtype;
  v_sale jsonb; v_consent jsonb; v_use jsonb; v_cancel jsonb; v_paid timestamptz; v_intent text;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can see this' using errcode = '42501'; end if;
  select * into r from horsegpt.refunds x where x.id = p_id and x.kind = 'chargeback';
  if r.id is null then return null; end if;

  if r.purchase_kind = 'plan' then
    select i.paid_at, i.stripe_payment_intent_id,
           jsonb_build_object('what', p.name || ' plan, billed by the ' || s.billing_interval, 'amount_cents', i.gross_cents, 'paid_at', i.paid_at,
                              'reference', i.stripe_invoice_id, 'receipt_url', i.hosted_invoice_url,
                              'covers_from', case when i.paid_at >= s.current_period_start - interval '1 day' then s.current_period_start end,
                              'covers_to', case when i.paid_at >= s.current_period_start - interval '1 day' then s.current_period_end end),
           case when s.renewal_consent_at is not null then
             jsonb_build_object('agreed_at', s.renewal_consent_at, 'version', s.renewal_terms_version, 'text_hash', s.consent_text_hash, 'interval', s.billing_interval) end,
           jsonb_build_object('asked_at', s.cancel_requested_at, 'ended_at', s.canceled_at)
      into v_paid, v_intent, v_sale, v_consent, v_cancel
      from horsegpt.invoices i left join horsegpt.subscriptions s on s.id = i.subscription_id left join horsegpt.plans p on p.slug = s.plan_slug
     where i.id = r.purchase_id;
    select jsonb_build_object('what', 'AI answers', 'count', count(*), 'first_at', min(u.created_at), 'last_at', max(u.created_at)) into v_use
      from horsegpt.ai_usage u where u.user_id = r.account_id and u.created_at >= v_paid and u.created_at < r.created_at and u.outcome in ('ok', 'backup');
  elsif r.purchase_kind = 'ticket' then
    select t.paid_at, t.payment_intent,
           jsonb_build_object('what', t.qty || ' x ' || t.ticket_name || ', ' || e.name, 'amount_cents', t.amount_cents, 'paid_at', t.paid_at,
                              'reference', t.stripe_session_id, 'receipt_url', null, 'covers_from', e.starts_on, 'covers_to', e.ends_on)
      into v_paid, v_intent, v_sale
      from horsegpt.event_ticket_orders t join horsegpt.events e on e.id = t.event_id where t.id = r.purchase_id;
  elsif r.purchase_kind = 'learn_item' then
    select b.paid_at, b.stripe_payment_intent,
           jsonb_build_object('what', b.item_title, 'amount_cents', b.amount_cents, 'paid_at', b.paid_at, 'reference', b.stripe_session_id, 'receipt_url', null)
      into v_paid, v_intent, v_sale from horsegpt.learn_purchases b where b.id = r.purchase_id;
  elsif r.purchase_kind = 'learn_membership' then
    select m.started_at,
           jsonb_build_object('what', 'Membership: ' || horsegpt.learn_seller_name(m.creator_id), 'amount_cents', m.monthly_cents, 'paid_at', m.started_at,
                              'reference', m.stripe_subscription_id, 'receipt_url', null, 'covers_from', m.started_at, 'covers_to', m.current_period_end),
           jsonb_build_object('asked_at', null, 'ended_at', m.canceled_at)
      into v_paid, v_sale, v_cancel from horsegpt.learn_memberships m where m.id = r.purchase_id;
  end if;
  if r.purchase_kind like 'learn%' then
    select jsonb_build_object('what', 'Lessons opened', 'count', count(*), 'first_at', min(l.opened_at), 'last_at', max(l.opened_at)) into v_use
      from horsegpt.learn_progress l where l.user_id = r.account_id and l.opened_at >= v_paid and l.opened_at < r.created_at;
  end if;

  perform horsegpt.audit_write('dispute.pack', 'refund', r.id::text, null, null, null);
  return jsonb_build_object(
    'dispute', jsonb_build_object('reference', r.stripe_ref, 'charge', r.charge_ref, 'payment_intent', v_intent, 'amount_cents', r.amount_cents,
                                  'currency', r.currency, 'status', r.status, 'reason', r.reason, 'opened_at', r.created_at, 'respond_by', r.respond_by),
    'buyer', (select jsonb_build_object('name', a.first_name || ' ' || a.last_name, 'email', u.email, 'member_no', a.member_no,
                                        'joined_at', a.created_at, 'last_sign_in_at', to_jsonb(u) ->> 'last_sign_in_at')
                from horsegpt.accounts a join auth.users u on u.id = a.user_id where a.user_id = r.account_id),
    'sale', v_sale, 'consent', v_consent, 'use', v_use, 'cancel', v_cancel,
    'refunds', (select coalesce(jsonb_agg(jsonb_build_object('reference', f.stripe_ref, 'amount_cents', f.amount_cents, 'status', f.status, 'at', f.created_at)
                                          order by f.created_at), '[]') from horsegpt.refunds f
                 where f.kind = 'refund' and f.invoice_id = r.invoice_id),
    'support', (select coalesce(jsonb_agg(jsonb_build_object('ticket_no', t.ticket_no, 'topic', t.topic, 'opened_at', t.created_at,
                                                             'first_reply_at', t.first_reply_at, 'status', t.status) order by t.created_at), '[]')
                  from horsegpt.support_tickets t where t.user_id = r.account_id and t.topic = 'plan' and t.created_at < r.created_at),
    'made_at', now());
end $$;

revoke all on function horsegpt.svc_dispute_save(jsonb, text), horsegpt.admin_disputes(integer), horsegpt.admin_dispute_pack(uuid)
  from public, anon, authenticated;
grant execute on function horsegpt.svc_dispute_save(jsonb, text) to service_role;
grant execute on function horsegpt.admin_disputes(integer), horsegpt.admin_dispute_pack(uuid) to authenticated;

-- Disputes already on file get their sale and reply-by date from the notices Stripe sent.
do $$
declare e record;
begin
  for e in select payload from horsegpt_lockbox.stripe_events where type like 'charge.dispute.%' and not livemode and handled_at is not null
            order by stripe_created, received_at loop
    perform horsegpt.svc_dispute_save(e.payload #> '{data,object}');
  end loop;
end $$;
