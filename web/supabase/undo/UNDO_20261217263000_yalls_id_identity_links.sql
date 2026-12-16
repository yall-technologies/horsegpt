-- UNDO 20261217263000
drop trigger if exists accounts_yalls_id_link on horsegpt.accounts;
drop function if exists yalls_id.link_horsegpt_account();
drop table if exists yalls_id.identity_links;
