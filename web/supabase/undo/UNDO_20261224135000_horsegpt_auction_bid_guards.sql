-- Undoes 20261224135000. Anyone signed in can bid again, ties are not looked for, and pages check for new prices every few seconds.
-- No sale, lot or bid is changed; card holds still open at Stripe lapse there on their own within 7 days.
do $$ begin
  if to_regclass('realtime.messages') is not null then drop policy if exists horsegpt_watch_auction on realtime.messages; end if;
end $$;
drop trigger if exists auction_lots_live on horsegpt.auction_lots;
drop trigger if exists auction_bids_ties on horsegpt.auction_bids;
drop trigger if exists auction_bids_card on horsegpt.auction_bids;
drop function if exists horsegpt.can_watch_auction(text);
drop function if exists horsegpt.auction_lot_live();
drop function if exists horsegpt.svc_auction_hold_released(text);
drop function if exists horsegpt.svc_auction_holds_due(integer);
drop function if exists horsegpt.svc_auction_hold_save(uuid, uuid, text, bigint);
drop function if exists horsegpt.admin_bid_flag_decide(uuid, text, text);
drop function if exists horsegpt.flag_tied_bid();
drop function if exists horsegpt.auction_ties(uuid, uuid, uuid);
drop function if exists horsegpt.guard_bid_card();
drop function if exists horsegpt.auction_hold_state(uuid);
drop function if exists horsegpt.auction_hold_ok(uuid, uuid);
drop function if exists horsegpt.auction_holds_on();
delete from core.node_sources where home_table in ('auction_card_holds', 'auction_bid_flags');
drop table if exists horsegpt.auction_bid_flags;
drop table if exists horsegpt.auction_card_holds;
delete from horsegpt.setting_definitions where key in ('auction_card_hold', 'auction_hold_cents', 'auction_hold_days', 'auction_tie_check');
delete from horsegpt.system_settings where key in ('auction_card_hold', 'auction_hold_cents', 'auction_hold_days', 'auction_tie_check');
