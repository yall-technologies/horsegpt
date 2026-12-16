-- Undo for 20261216190000_horsegpt_legal_requests.sql. Export the table first if it has rows you need.
drop function if exists horsegpt.submit_legal_request(text, text, jsonb);
drop table if exists horsegpt.legal_requests;
-- Put handle_new_user back: re-run the function from the Dec 15 backup schema.sql (live version before this change).
-- (re-run the old handle_new_user BEFORE dropping the column)
alter table horsegpt.accounts drop column if exists age_group;
