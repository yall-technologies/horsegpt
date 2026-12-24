-- Undo of 20261224184000_horsegpt_event_live_stamp.sql. Undo this branch's code first: the app calls this function.
drop function if exists horsegpt.event_live_stamp(uuid);
