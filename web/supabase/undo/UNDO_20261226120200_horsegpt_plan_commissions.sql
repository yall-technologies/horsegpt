-- Puts the sale event back as it was and takes the plan commission lines out, with the invite screens' own functions and wording.
drop trigger if exists sale_events_commission on horsegpt.sale_events;
drop trigger if exists invoices_commission on horsegpt.invoices;
CREATE OR REPLACE FUNCTION horsegpt.emit_sale_event()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
      'stripe_id', new.stripe_ref, 'test_mode', v_test,
      'paid_upline', (select coalesce(jsonb_agg(jsonb_build_object('tier', u.tier, 'yalls_id', u.user_id) order by u.tier), '[]'::jsonb)
                       from horsegpt.paying_upline(new.account_id, 4) u))), new.occurred_at);
  return null;
end $function$
;
drop function if exists horsegpt.invite_set_label(uuid, text);
drop function if exists horsegpt.my_team_pages();
drop function if exists horsegpt.my_invite_program();
drop function if exists horsegpt.my_invite_earnings(integer);
drop function if exists horsegpt._plan_commission_on_net();
drop function if exists horsegpt._plan_commission_on_event();
drop function if exists horsegpt._plan_commission(uuid);
drop table if exists horsegpt.plan_affiliate_earnings;
delete from core.node_sources where home_table = 'plan_affiliate_earnings';
delete from horsegpt.setting_definitions where key in ('invite_disclosure', 'invite_posts');
delete from horsegpt.system_settings where key in ('invite_disclosure', 'invite_posts');
