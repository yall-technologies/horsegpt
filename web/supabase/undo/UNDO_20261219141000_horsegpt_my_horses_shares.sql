-- Undo for 20261219141000_horsegpt_my_horses_shares.sql (My Horses E2 / W6). Removes the copy rule, the checks and
-- the functions, the setting and the switch. ownership_shares, ownership_requests, ownership_real and
-- my_horses_events stay (unused). Today's owner ties, share columns and the old ownership_changes were never touched.
drop trigger if exists ownership_tie_copy on horsegpt.animal_ties;
drop trigger if exists ownership_real_refresh on horsegpt.ownership_shares;
drop trigger if exists ownership_chain on horsegpt.ownership_shares;
drop function if exists horsegpt.ownership_tie_copy();
drop function if exists horsegpt.ownership_sync_from_ties(uuid, text);
drop function if exists horsegpt.shares_holder_find(text);
drop function if exists horsegpt.shares_for(text, uuid);
drop function if exists horsegpt.shares_sign(uuid, boolean);
drop function if exists horsegpt.shares_request(text, uuid, jsonb, text);
drop function if exists horsegpt.ownership_signers(text, uuid, jsonb);
drop function if exists horsegpt.ownership_apply(uuid);
drop function if exists horsegpt.ownership_real_refresh();
drop function if exists horsegpt.ownership_real_build(text, uuid);
drop function if exists horsegpt.ownership_chain_check();
drop function if exists horsegpt.ownership_below(uuid, integer);
drop function if exists horsegpt.ownership_pages_above(uuid, integer);
drop function if exists horsegpt.ownership_total_assert(text, uuid);
drop function if exists horsegpt.ownership_signer(text, uuid, uuid, uuid);
delete from horsegpt.feature_switches where key = 'my_horses_shares_on';
delete from horsegpt.system_settings where key = 'ownership_chain_most_hops';
