-- 20261217091000 horsegpt_minor_commission_teens_earn
-- Kinnon 2026-12-16 05:20Z (decision card): teens 13-17 are paid directly; under-13 earnings go via the parent account.
-- Lifts the inviter-age guard from 20261217090000: money events are emitted for every inviter again.
-- Keeps horsegpt.member_age_group() and age_group / inviter_age_group in every event (schema_version 3),
-- so Yalls Affiliates / Yalls Cash can route an under-13 earner's money to the parent account.
-- (Under-13 never has its own account today, so no under-13 inviter exists yet.)
-- Undo: web/supabase/undo/UNDO_20261217091000_horsegpt_minor_commission_teens_earn.sql (re-applies the 090000 guard).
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
