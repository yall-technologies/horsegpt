-- Undo for 20261216030000_horsegpt_legal_requests.sql. Export the table first if it has rows you need.
drop function if exists horsegpt.submit_legal_request(text, text, jsonb);
drop table if exists horsegpt.legal_requests;
-- Put the sign-up trigger back exactly as in 20261216020000_horsegpt_allow_minors.sql (section 2): re-run that block.
alter table horsegpt.accounts drop column if exists age_group;
