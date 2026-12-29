-- Undo: what a deleted member typed for a barn or on somebody else's horse goes with them again. Records already handed over stay with their owner.
drop trigger if exists horsegpt_records_stay on auth.users;
drop function if exists horsegpt._records_stay();
