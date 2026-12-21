drop function if exists horsegpt.lane4_wallet_gate();
drop function if exists horsegpt.lane4_cash_transfer(text, integer, text, text);
drop function if exists horsegpt.lane4_ensure_wallet();
drop table if exists horsegpt.cash_transfers;
drop table if exists horsegpt.cash_wallets;
