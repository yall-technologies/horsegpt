-- UNDO 20261217113000_horsegpt_learn_affiliates. Export horsegpt.learn_affiliate_earnings first: its rows are lost.
-- Puts back the 20261216210000 yalls_id.events allow-list.
begin;
drop trigger if exists creator_earnings_affiliate_split on horsegpt.creator_earnings;
drop function if exists horsegpt.learn_affiliate_split();
drop function if exists horsegpt.learn_my_affiliate_summary();
drop function if exists horsegpt.svc_learn_affiliate_mark_paid_out(uuid[], text);
drop view if exists yalls_id.learn_affiliate_earnings;
drop table if exists horsegpt.learn_affiliate_earnings;
delete from horsegpt.system_settings where key in ('learn_affiliate_pool_bps', 'learn_affiliate_tier_bps');
create or replace view yalls_id.events with (security_barrier = true) as
  select e.seq, e.kind, e.dedupe_key,
         coalesce((select jsonb_object_agg(k.key, k.value) from jsonb_each(e.payload) k
                   where k.key in ('schema_version', 'source_app', 'invite_id', 'yalls_id', 'member_no',
                                   'inviter_yalls_id', 'inviter_member_no', 'old_inviter_yalls_id', 'new_inviter_yalls_id',
                                   'changed_by_yalls_id', 'old_status', 'new_status', 'channel', 'expires_at',
                                   'gross_cents', 'fee_cents', 'tax_cents', 'net_cents', 'currency', 'plan',
                                   'invoice_id', 'stripe_invoice_id', 'stripe_id', 'test_mode')), '{}'::jsonb) as payload,
         e.occurred_at
  from horsegpt.outbound_events e;
revoke all on yalls_id.events from public, anon, authenticated;
grant select on yalls_id.events to yalls_id_reader;
-- Note: Learn sale/refund events already written to horsegpt.outbound_events stay (dedupe keys contain ':learn:').
commit;
