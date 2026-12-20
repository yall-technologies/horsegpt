-- Undo Day-1 privacy tables.
drop function if exists horsegpt.display_name_safe(uuid);
drop table if exists horsegpt.lent_card_shares;
drop table if exists horsegpt.vetvault_access_grants;
