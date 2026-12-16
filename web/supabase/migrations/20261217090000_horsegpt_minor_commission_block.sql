-- 20261217090000 horsegpt_minor_commission_block
-- Kinnon rule: no payouts for under-18s (Kinnon corrections row 17).
-- 1. horsegpt.member_age_group(uuid): '18_plus', '13_17' or 'unknown' (under-13 never has an account).
--    Adult = age_group '18_plus' OR is_18_plus true OR adult_on reached (teens turn adult automatically).
-- 2. affiliate_payload adds age_group (the member) and inviter_age_group (the earner) to every event.
-- 3. Money events (sale_paid, refund, chargeback) are NOT emitted when the inviter (the person who
--    would be paid) is not a confirmed adult. Unknown age counts as minor (fail closed).
--    The sale itself is untouched; only the commission event to Yalls Affiliates is skipped.
-- Undo: web/supabase/undo/UNDO_20261217090000_horsegpt_minor_commission_block.sql
-- Never touches fleet_ops or mail.

create or replace function horsegpt.member_age_group(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when p_user is null then 'unknown'
    when a.user_id is null then 'unknown'
    when a.age_group = '18_plus' or a.is_18_plus is true
      or (a.adult_on is not null and a.adult_on <= current_date) then '18_plus'
    when a.age_group = '13_17' or a.is_18_plus is false then '13_17'
    else 'unknown' end
  from (select 1) d left join horsegpt.accounts a on a.user_id = p_user;
$$;
revoke all on function horsegpt.member_age_group(uuid) from public, anon, authenticated;

create or replace function horsegpt.affiliate_payload(p_invite uuid, p_inviter uuid, p_invitee uuid, p_extra jsonb default '{}'::jsonb)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'schema_version', 3,
    'source_app', 'horsegpt',
    'invite_id', p_invite,
    'inviter_yalls_id', p_inviter,
    'inviter_member_no', (select a.member_no from horsegpt.accounts a where a.user_id = p_inviter),
    'inviter_age_group', case when p_inviter is not null then horsegpt.member_age_group(p_inviter) end,
    'yalls_id', p_invitee,
    'member_no', (select a.member_no from horsegpt.accounts a where a.user_id = p_invitee),
    'age_group', case when p_invitee is not null then horsegpt.member_age_group(p_invitee) end
  )) || (coalesce(p_extra, '{}'::jsonb) - 'email' - 'card' - 'name' - 'first_name' - 'last_name' - 'reason'
         - 'age_group' - 'inviter_age_group');
$$;
revoke all on function horsegpt.affiliate_payload(uuid, uuid, uuid, jsonb) from public, anon, authenticated;

-- Same body as 20261216210000, plus the minor guard.
create or replace function horsegpt.emit_sale_event()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_inviter uuid; v_invite uuid; v_kind text; v_inv horsegpt.invoices%rowtype; v_test boolean;
begin
  v_kind := case new.kind when 'sale' then 'sale_paid' else new.kind end;
  select a.invited_by, a.invite_id into v_inviter, v_invite from horsegpt.accounts a where a.user_id = new.account_id;
  -- No commission for under-18 earners: skip the money event entirely.
  if v_inviter is not null and horsegpt.member_age_group(v_inviter) <> '18_plus' then
    return null;
  end if;
  select * into v_inv from horsegpt.invoices i where i.id = new.invoice_id;
  v_test := not coalesce((select (s.value #>> '{}')::boolean from horsegpt.system_settings s where s.key = 'stripe_live_mode'), false);
  perform horsegpt.emit_event(v_kind, v_kind || ':' || new.stripe_ref,
    horsegpt.affiliate_payload(v_invite, v_inviter, new.account_id, jsonb_build_object(
      'gross_cents', case when new.kind = 'sale' then coalesce(v_inv.gross_cents, new.amount_cents) else new.amount_cents end,
      'fee_cents', case when new.kind = 'sale' then v_inv.fee_cents end,
      'tax_cents', case when new.kind = 'sale' then v_inv.tax_cents end,
      'net_cents', case when new.kind = 'sale' then v_inv.net_cents end,
      'currency', new.currency, 'plan', new.plan_slug,
      'invoice_id', new.invoice_id, 'stripe_invoice_id', v_inv.stripe_invoice_id,
      'stripe_id', new.stripe_ref, 'test_mode', v_test)), new.occurred_at);
  return null;
end $$;

create or replace function horsegpt.service_emit_billing_event(p_kind text, p_external_id text, p_user uuid,
  p_amount_cents bigint, p_currency text default 'usd', p_occurred timestamptz default now(), p_extra jsonb default '{}'::jsonb)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare v_kind text; v_inviter uuid; v_invite uuid;
begin
  if p_kind not in ('sale', 'sale_paid', 'paid', 'refund', 'chargeback') then raise exception 'Unknown billing event' using errcode = '22023'; end if;
  if char_length(coalesce(p_external_id, '')) < 3 then raise exception 'External id required' using errcode = '22023'; end if;
  v_kind := case when p_kind in ('sale', 'paid') then 'sale_paid' else p_kind end;
  select a.invited_by, a.invite_id into v_inviter, v_invite from horsegpt.accounts a where a.user_id = p_user;
  -- No commission for under-18 earners: emit nothing, report false.
  if v_inviter is not null and horsegpt.member_age_group(v_inviter) <> '18_plus' then
    return false;
  end if;
  return horsegpt.emit_event(v_kind, v_kind || ':' || p_external_id,
    horsegpt.affiliate_payload(v_invite, v_inviter, p_user,
      jsonb_build_object('stripe_id', p_external_id, 'gross_cents', p_amount_cents,
                         'currency', lower(coalesce(p_currency, 'usd'))) || coalesce(p_extra, '{}'::jsonb)),
    p_occurred);
end $$;
