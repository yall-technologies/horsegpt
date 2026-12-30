-- Undo of 20261226213900: the download loses the parts Accounts added, and an owner named twice on their own barn, group or horse can't be deleted again. Records already handed over stay where they are.
drop trigger if exists horsegpt_things_go on auth.users;
drop function if exists horsegpt._things_go();
drop function if exists horsegpt.accounts_my_data();
drop function if exists horsegpt.setup_answers_batch(jsonb, integer);
