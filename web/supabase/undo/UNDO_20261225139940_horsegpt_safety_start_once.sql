-- Undo of 20261225139940_horsegpt_safety_start_once.sql. Put the older web version back first: the newer one can't start a check-in without this function.
-- Check-ins stay; only the key that marked their tries goes.
drop function if exists horsegpt.safety_start(timestamptz, uuid[], uuid, uuid);
alter table horsegpt_lockbox.safety_checkins drop column if exists start_key;
