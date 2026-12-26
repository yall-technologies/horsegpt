-- Undo of 20261225230200_horsegpt_breeding_contracts.sql. Take the screens back first: they read this. Signed contracts and certificates go with it, so export them first.
drop trigger if exists breedings_delete_guard on horsegpt.breedings;
drop table if exists horsegpt.breeding_certificates;
drop table if exists horsegpt.breeding_contract_signatures;
drop table if exists horsegpt.breeding_contracts;
drop table if exists horsegpt.breeding_contract_templates;
drop function if exists horsegpt.guard_breeding_delete();
drop function if exists horsegpt.breeding_certificate_sign(uuid, text);
drop function if exists horsegpt.breeding_contract_done(uuid);
drop function if exists horsegpt.breeding_contract_paper(uuid, text);
drop function if exists horsegpt.breeding_contract_close(uuid, text);
drop function if exists horsegpt.breeding_contract_sign(uuid, text);
drop function if exists horsegpt.breeding_contract_send(uuid, text, text, boolean);
drop function if exists horsegpt.breeding_contract_words(uuid);
drop function if exists horsegpt.breeding_facts(uuid);
drop function if exists horsegpt.breeding_words_mark(jsonb, text);
delete from core.graph_pathways where source_table in ('breeding_contract_templates', 'breeding_contracts', 'breeding_contract_signatures', 'breeding_certificates');
delete from core.node_sources where home_table in ('breeding_contract_templates', 'breeding_contracts', 'breeding_contract_signatures', 'breeding_certificates');
