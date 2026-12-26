-- Undo of 20261225117000_horsegpt_horse_dna_and_records.sql. Take the screens back first: they read these tables.
-- DNA tests and answers are dropped with their tables, so the pipeline's backup must be kept. Horses already tied to a registry record stay tied.
drop function if exists horsegpt.horse_record_answer(uuid, text, boolean, int);
drop table if exists horsegpt.horse_dna_tests;
drop table if exists horsegpt.horse_record_answers;
drop function if exists horsegpt.horse_dna_guard();
delete from core.graph_pathways where source_table = 'horse_dna_tests';
delete from core.node_sources where home_table = 'horse_dna_tests';
delete from horsegpt.setting_definitions where key in ('horse_dna_kinds', 'horse_dna_labs', 'horse_dna_max', 'horse_dna_shown_first', 'horse_record_least', 'horse_deadline_days');
delete from horsegpt.system_settings where key in ('horse_dna_kinds', 'horse_dna_labs', 'horse_dna_max', 'horse_dna_shown_first', 'horse_record_least', 'horse_deadline_days');
delete from core.graph_pathways where source_table in ('horse_record_answers');
delete from core.node_sources where home_table in ('horse_record_answers');
