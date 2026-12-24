-- Undoes 20261224133000. A seller can settle a paid order alone again.
-- The new columns stay, so no buyer's release or reported problem is lost.
drop trigger if exists tradingpost_settle_guard on horsegpt.tradingpost_orders;
drop function if exists horsegpt.tradingpost_settle_guard();
drop function if exists horsegpt.tradingpost_decide(uuid, boolean, text);
drop function if exists horsegpt.tradingpost_problem(uuid, text);
drop function if exists horsegpt.tradingpost_release(uuid);
drop function if exists horsegpt.tradingpost_open_order(uuid);
