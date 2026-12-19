-- Undo for 20261219149000_horsegpt_messages_owner_handover.sql (Messages M13b / W27). Removes the hand-over function
-- and its switch. Owners already handed over stay as they are (the role column keeps its values).
drop function if exists horsegpt.dm_owner_handover(uuid, uuid);
delete from horsegpt.feature_switches where key = 'messages_owner_handover_on';
