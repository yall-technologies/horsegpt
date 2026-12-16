-- UNDO 20261217090000_horsegpt_minor_commission_block: puts back the 20261216210000 definitions.
begin;
create or replace function horsegpt.affiliate_payload(p_invite uuid, p_inviter uuid, p_invitee uuid, p_extra jsonb default '{}'::jsonb)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'schema_version', 2,
    'source_app', 'horsegpt',
    'invite_id', p_invite,
    'inviter_yalls_id', p_inviter,
    'inviter_member_no', (select a.member_no from horsegpt.accounts a where a.user_id = p_inviter),
    'yalls_id', p_invitee,
    'member_no', (select a.member_no from horsegpt.accounts a where a.user_id = p_invitee)
  )) || (coalesce(p_extra, '{}'::jsonb) - 'email' - 'card' - 'name' - 'first_name' - 'last_name' - 'reason');
$$;

create or replace function horsegpt.emit_sale_event()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_inviter uuid; v_invite uuid; v_kind text; v_inv horsegpt.invoices%rowtype; v_test boolean;
begin
  v_kind := case new.kind when 'sale' then 'sale_paid' else new.kind end;
  select a.invited_by, a.invite_id into v_inviter, v_invite from horsegpt.accounts a where a.user_id = new.account_id;
  select * into v_inv from horsegpt.invoices i where i.id = new.invoice_id;
  -- The webhook refuses live-mode Stripe events today, so this is true until the 'stripe_live_mode' setting is on.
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
  return horsegpt.emit_event(v_kind, v_kind || ':' || p_external_id,
    horsegpt.affiliate_payload(v_invite, v_inviter, p_user,
      jsonb_build_object('stripe_id', p_external_id, 'gross_cents', p_amount_cents,
                         'currency', lower(coalesce(p_currency, 'usd'))) || coalesce(p_extra, '{}'::jsonb)),
    p_occurred);
end $$;
revoke all on function horsegpt.affiliate_payload(uuid, uuid, uuid, jsonb) from public, anon, authenticated;
drop function if exists horsegpt.member_age_group(uuid);
commit;
