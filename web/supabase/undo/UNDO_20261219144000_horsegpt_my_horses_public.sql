-- Undo for 20261219144000_horsegpt_my_horses_public.sql (My Horses E5 / W9). Removes the one read, the cards, search,
-- chip lookup and offline-send functions, the read policy, the settings and the switch. The new visibility rows,
-- chip_lookups and sync_ops stay (unused).
drop policy if exists sync_ops_own on horsegpt.sync_ops;
drop function if exists horsegpt.sync_op_finish(uuid, jsonb);
drop function if exists horsegpt.sync_op_begin(uuid, uuid, text, timestamptz);
drop function if exists horsegpt.chip_tell_owner(uuid, text);
drop function if exists horsegpt.find_by_chip(text);
drop function if exists horsegpt.public_horse_search(text);
drop function if exists horsegpt.members_horse_card(uuid);
drop function if exists horsegpt.public_horse_card(uuid);
drop function if exists horsegpt.horse_fields(uuid);
drop function if exists horsegpt.horse_group_ok(uuid, text);
delete from horsegpt.feature_switches where key = 'my_horses_public_card_on';
delete from horsegpt.system_settings where key in ('chip_lookup_per_hour', 'public_search_most_shown', 'sync_ops_keep_days');
