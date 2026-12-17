-- UNDO 20261217114000_horsegpt_learn_refund_hold (refund dates already moved stay as they are).
drop trigger if exists creator_earnings_refund_hold on horsegpt.creator_earnings;
drop function if exists horsegpt.learn_refund_hold();
