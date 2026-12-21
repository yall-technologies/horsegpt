drop function if exists horsegpt.lane4_pool_guard(text);
drop function if exists horsegpt.lane4_public_read_timeout();
drop function if exists horsegpt.lane4_webhook_fail(uuid, text);
drop function if exists horsegpt.lane4_require_idempotency(text, text, uuid);
drop function if exists horsegpt.lane4_reconcile_ledger();
drop function if exists horsegpt.lane4_reverse_ledger(uuid, text);
drop function if exists horsegpt.lane4_post_ledger(uuid, text, text, integer);
drop function if exists horsegpt.commerce_rule_int(text);
drop table if exists horsegpt_lockbox.tax_w8;
drop table if exists horsegpt.payout_signatures;
drop table if exists horsegpt.payout_screens;
drop table if exists horsegpt.pay_intents;
drop table if exists horsegpt.pay_accounts;
delete from horsegpt.setting_definitions where key in (
  'learn_affiliate_tier_bps', 'learn_earnings_hold_days', 'learn_affiliate_pool_bps',
  'attribution_window_days', 'business_lead_hold_days'
);
drop table if exists horsegpt.commerce_rules;
