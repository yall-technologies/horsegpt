-- The refund desk: staff see what a member paid and give it back from Admin, without the database or Stripe's own screen.
-- Undo: supabase/undo/UNDO_20261226150000_horsegpt_refund_desk.sql

insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('refund_desk', false, true, 'Staff can give money back from a member''s Admin page. Off: payments still show and no new refund can start. Asking Stripe again about one already sent still works.')
on conflict (key) do nothing;

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('member_payments_rows', '200'::jsonb, false, false, 'The most payments shown on a member''s Admin page, newest first.', 'integer', 20, 1000, null, false, 'Member payments: most rows', 'Payments', 'rows'),
  ('gift_wall_rows', '500'::jsonb, false, false, 'The most gifts a fundraiser''s page lists, newest first. The total always counts every gift.', 'integer', 20, 2000, null, false, 'Fundraiser gifts: most rows', 'Payments', 'rows')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'admin-support', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('member_payments_rows', 'gift_wall_rows')
on conflict (key) do nothing;

-- 1. A refund can belong to a ticket, a lesson or a gift too, not only a plan bill.
alter table horsegpt.refunds add column paid_kind text check (paid_kind in ('plan', 'ticket', 'lesson', 'gift'));
alter table horsegpt.refunds add column paid_id uuid;
create index refunds_paid_idx on horsegpt.refunds (paid_kind, paid_id);
alter table horsegpt.fundraiser_donations add column refunded_at timestamptz;

-- 2. One list of everything a member paid by card.
create function horsegpt.member_payments(p_user uuid)
returns table (kind text, id uuid, title text, paid_cents integer, currency text, paid_at timestamptz, is_paid boolean, charge text, payment_intent text)
language sql stable security definer set search_path = '' as $$
  select 'plan', i.id, coalesce(p.name || ' plan', 'Plan'), i.gross_cents, i.currency, i.paid_at, i.status = 'paid', i.stripe_charge_id, i.stripe_payment_intent_id
    from horsegpt.invoices i left join horsegpt.subscriptions s on s.id = i.subscription_id left join horsegpt.plans p on p.slug = s.plan_slug
   where i.account_id = p_user and i.gross_cents > 0
  union all
  select 'ticket', t.id, t.qty || ' x ' || t.ticket_name, t.amount_cents, t.currency, t.paid_at, t.status = 'paid', null, t.payment_intent
    from horsegpt.event_ticket_orders t where t.buyer_id = p_user
  union all
  select 'lesson', b.id, b.item_title, b.amount_cents, b.currency, b.paid_at, b.status = 'paid', null, b.stripe_payment_intent
    from horsegpt.learn_purchases b where b.buyer_id = p_user and b.paid_at is not null
  union all
  select 'gift', d.id, 'Gift to ' || f.title, d.amount_cents, 'usd', d.paid_at, d.status = 'paid' and d.refunded_at is null, null, d.payment_intent
    from horsegpt.fundraiser_donations d join horsegpt.fundraisers f on f.id = d.fundraiser_id
   where d.donor_id = p_user and d.paid_at is not null;
$$;
revoke all on function horsegpt.member_payments(uuid) from public, anon, authenticated;

create function horsegpt.admin_member_payments(p_user uuid)
returns table (kind text, id uuid, title text, paid_cents integer, left_cents integer, currency text, paid_at timestamptz, can_refund boolean, refund_id uuid, refund_status text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can do that' using errcode = '42501'; end if;
  return query
    select m.kind, m.id, m.title, m.paid_cents, m.paid_cents - g.back, m.currency, m.paid_at,
           horsegpt.starter_switch_on('refund_desk') and m.is_paid and m.paid_cents > g.back and coalesce(m.payment_intent, m.charge) is not null, l.id, l.status
      from horsegpt.member_payments(p_user) m
      cross join lateral (select coalesce(sum(r.amount_cents), 0)::integer back from horsegpt.refunds r
         where r.kind = 'refund' and r.status in ('requested', 'pending', 'succeeded')
           and ((r.paid_kind = m.kind and r.paid_id = m.id) or (m.kind = 'plan' and r.invoice_id = m.id))) g
      left join lateral (select r.id, r.status from horsegpt.refunds r
         where r.kind = 'refund' and ((r.paid_kind = m.kind and r.paid_id = m.id) or (m.kind = 'plan' and r.invoice_id = m.id))
         order by (r.status = 'requested') desc, r.created_at desc limit 1) l on true
     order by m.paid_at desc nulls last limit horsegpt.setting_int('member_payments_rows');
end $$;
revoke all on function horsegpt.admin_member_payments(uuid) from public, anon;
grant execute on function horsegpt.admin_member_payments(uuid) to authenticated;

-- 3. Start a refund. Plans keep their own rules (admin_request_refund). The rest are given back in full, inside the same staff limit.
create function horsegpt.admin_start_refund(p_kind text, p_id uuid, p_amount_cents integer, p_reason text)
returns table (refund_id uuid, charge text, payment_intent text, amount_cents integer)
language plpgsql security definer set search_path = '' as $$
declare v_who uuid; m record; v_limit integer; v_id uuid;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can refund' using errcode = '42501'; end if;
  if not horsegpt.starter_switch_on('refund_desk') then raise exception 'HG_REFUNDS_OFF: refunds are switched off' using errcode = '42501'; end if;
  if p_kind = 'plan' then
    select r.refund_id into v_id from horsegpt.admin_request_refund(p_id, p_amount_cents, p_reason) r;
    update horsegpt.refunds r set paid_kind = 'plan', paid_id = p_id where r.id = v_id;
    return query select v_id, i.stripe_charge_id, i.stripe_payment_intent_id, p_amount_cents from horsegpt.invoices i where i.id = p_id;
    return;
  end if;
  if coalesce(char_length(btrim(p_reason)), 0) < horsegpt.audit_reason_min() then raise exception 'HG_REASON_REQUIRED: give a reason' using errcode = '22023'; end if;
  -- The lock keeps two people from refunding the same payment at the same moment.
  if p_kind = 'ticket' then select t.buyer_id into v_who from horsegpt.event_ticket_orders t where t.id = p_id for update;
  elsif p_kind = 'lesson' then select b.buyer_id into v_who from horsegpt.learn_purchases b where b.id = p_id for update;
  elsif p_kind = 'gift' then select d.donor_id into v_who from horsegpt.fundraiser_donations d where d.id = p_id for update;
  end if;
  select * into m from horsegpt.member_payments(v_who) x where x.kind = p_kind and x.id = p_id;
  if not found or not m.is_paid or m.payment_intent is null or exists (select 1 from horsegpt.refunds r
      where r.paid_kind = p_kind and r.paid_id = p_id and r.status in ('requested', 'pending', 'succeeded')) then
    raise exception 'HG_NOT_REFUNDABLE: nothing left to refund' using errcode = '22023';
  end if;
  if p_amount_cents is distinct from m.paid_cents then raise exception 'HG_FULL_ONLY: only the full amount' using errcode = '22023'; end if;
  if not horsegpt.is_owner() then
    select coalesce(ad.refund_limit_cents, (horsegpt.setting('helper_default_refund_limit_cents') #>> '{}')::int, 0) into v_limit
      from horsegpt.admins ad where ad.user_id = (select auth.uid());
    if m.paid_cents > v_limit then raise exception 'HG_OVER_LIMIT: your refund limit is % cents; ask the Owner', v_limit using errcode = '42501'; end if;
  end if;
  insert into horsegpt.refunds (account_id, kind, amount_cents, currency, status, reason, requested_by, paid_kind, paid_id)
  values (v_who, 'refund', m.paid_cents, m.currency, 'requested', left(btrim(p_reason), 500), (select auth.uid()), p_kind, p_id) returning id into v_id;
  perform horsegpt.audit_write('refund.request', p_kind, p_id::text, null, jsonb_build_object('refund_id', v_id, 'amount_cents', m.paid_cents), btrim(p_reason));
  return query select v_id, m.charge, m.payment_intent, m.paid_cents;
end $$;
revoke all on function horsegpt.admin_start_refund(text, uuid, integer, text) from public, anon;
grant execute on function horsegpt.admin_start_refund(text, uuid, integer, text) to authenticated;

-- 4. Stripe gave no answer: ask again about the same refund. The app first looks for this refund's number at Stripe and only sends it when it isn't there.
create function horsegpt.admin_refund_again(p_refund uuid, p_reason text)
returns table (refund_id uuid, charge text, payment_intent text, amount_cents integer)
language plpgsql security definer set search_path = '' as $$
declare r horsegpt.refunds;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can refund' using errcode = '42501'; end if;
  if coalesce(char_length(btrim(p_reason)), 0) < horsegpt.audit_reason_min() then raise exception 'HG_REASON_REQUIRED: give a reason' using errcode = '22023'; end if;
  select * into r from horsegpt.refunds x where x.id = p_refund and x.kind = 'refund' and x.status = 'requested' and x.stripe_ref is null;
  if not found then raise exception 'HG_NOT_REFUNDABLE: already answered' using errcode = '22023'; end if;
  perform horsegpt.audit_write('refund.check_again', 'refund', r.id::text, null, null, btrim(p_reason));
  return query select r.id, m.charge, m.payment_intent, r.amount_cents from horsegpt.member_payments(r.account_id) m
    where m.kind = coalesce(r.paid_kind, 'plan') and m.id = coalesce(r.paid_id, r.invoice_id);
end $$;
revoke all on function horsegpt.admin_refund_again(uuid, text) from public, anon;
grant execute on function horsegpt.admin_refund_again(uuid, text) to authenticated;

-- 5. A gift given back stops counting toward the fundraiser.
create function horsegpt.svc_gift_refunded(p_intent text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt.fundraiser_donations set refunded_at = now() where payment_intent = p_intent and status = 'paid' and refunded_at is null;
  return exists (select 1 from horsegpt.fundraiser_donations d where d.payment_intent = p_intent);
end $$;
revoke all on function horsegpt.svc_gift_refunded(text) from public, anon, authenticated;
grant execute on function horsegpt.svc_gift_refunded(text) to service_role;

-- 5b. The two places that add up or list gifts skip the ones given back.
CREATE OR REPLACE FUNCTION horsegpt.fundraiser_progress(p_ids uuid[])
 RETURNS TABLE(fundraiser_id uuid, raised_cents bigint, donors integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select f.id, coalesce(sum(d.amount_cents) filter (where d.status = 'paid' and d.refunded_at is null), 0)::bigint,
         (count(distinct d.donor_id) filter (where d.status = 'paid' and d.refunded_at is null))::int
  from horsegpt.fundraisers f
  left join horsegpt.fundraiser_donations d on d.fundraiser_id = f.id
  where f.id = any (p_ids) and horsegpt.is_member()
  group by f.id;
$function$;

CREATE OR REPLACE FUNCTION horsegpt.fundraiser_donors(p_fundraiser uuid)
 RETURNS TABLE(id uuid, name text, amount_cents integer, message text, paid_at timestamp with time zone, mine boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select d.id, case when d.show_name then horsegpt.community_name(d.donor_id) else null end,
         d.amount_cents, d.message, d.paid_at, d.donor_id = (select auth.uid())
  from horsegpt.fundraiser_donations d
  join horsegpt.fundraisers f on f.id = d.fundraiser_id
  where d.fundraiser_id = p_fundraiser and d.status = 'paid' and d.refunded_at is null and horsegpt.is_member()
    and (horsegpt.is_team_admin(f.profile_id) or not horsegpt.blocked_either(f.created_by))
  order by d.paid_at desc nulls last
  limit horsegpt.setting_int('gift_wall_rows');
$function$;

-- 6. Write down Stripe's answer once, close the gift, and tell the member their money is coming back.
create function horsegpt.svc_refund_answer(p_refund uuid, p_ref text, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare r horsegpt.refunds; v_first boolean;
begin
  select * into r from horsegpt.refunds x where x.id = p_refund for update;
  if not found then raise exception 'HG_NOT_FOUND: no such refund' using errcode = '22023'; end if;
  v_first := p_status in ('pending', 'succeeded') and not exists (select 1 from horsegpt.notifications n where n.kind = 'refund' and n.ref_id = r.id);
  if r.status in ('requested', 'pending') then
    update horsegpt.refunds set stripe_ref = coalesce(stripe_ref, p_ref), status = p_status, updated_at = now() where id = r.id;
  end if;
  if r.paid_kind = 'gift' and p_status = 'succeeded' then
    update horsegpt.fundraiser_donations set refunded_at = now() where id = r.paid_id and status = 'paid' and refunded_at is null;
  end if;
  if v_first then
    perform horsegpt.notify(r.account_id, 'account', 'refund', 'Your refund is on its way',
      'We sent back $' || to_char(r.amount_cents / 100.0, 'FM999999990.00') || '. Banks usually show it in 5 to 10 days.', '/settings', null, 'refund', r.id);
  end if;
end $$;
revoke all on function horsegpt.svc_refund_answer(uuid, text, text) from public, anon, authenticated;
grant execute on function horsegpt.svc_refund_answer(uuid, text, text) to service_role;
