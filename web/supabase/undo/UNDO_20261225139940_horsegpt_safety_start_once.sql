-- Undo of 20261225139940_horsegpt_safety_start_once.sql. Put the older web version back first: the newer one can't start a check-in without this function.
-- Check-ins stay; only the key and the number that marked their tries go.
drop function if exists horsegpt.safety_start(timestamptz, uuid[], uuid, uuid, integer);
alter table horsegpt_lockbox.safety_checkins drop column if exists start_key, drop column if exists start_try;
