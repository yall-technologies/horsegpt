-- Undo of 20261227000000_horsegpt_horse_papers.sql. Take the screens back first: they read these tables.
-- Papers made are dropped with their table, and what staff wrote on DNA tests with its columns, so the pipeline's backup must be kept.
drop trigger if exists animals_dna_orders_over on horsegpt.animals;
drop trigger if exists animals_hand_overs_go on horsegpt.animals;
drop function if exists horsegpt.animals_hand_overs_go();
drop function if exists horsegpt.dna_orders_over();
drop policy if exists stablebook_dna_orders_managers on horsegpt.stablebook_dna_orders;
drop function if exists horsegpt.horse_papers_open(text);
drop function if exists horsegpt.horse_papers_stop(uuid);
drop function if exists horsegpt.horse_papers_make(uuid, text);
drop function if exists horsegpt.horse_dna_ask(uuid, text);
drop function if exists horsegpt.horse_dna_step(uuid, text, date);
drop function if exists horsegpt.admin_dna_order(uuid, text, text, text, text, text);
drop function if exists horsegpt.admin_dna_price(text, text, int, boolean, text);
drop table if exists horsegpt.horse_papers;
drop function if exists horsegpt.horse_dna_matched(uuid);
drop function if exists horsegpt.horse_papers_facts(uuid);
drop index if exists horsegpt.idx_stablebook_dna_orders_animal;
drop index if exists horsegpt.idx_stablebook_dna_orders_for;
alter table horsegpt.stablebook_dna_orders drop constraint if exists stablebook_dna_orders_animal_id_fkey;
alter table horsegpt.stablebook_dna_orders drop column if exists sire, drop column if exists dam, drop column if exists lab_number, drop column if exists note, drop column if exists sent_on,
  drop column if exists result, drop column if exists result_on, drop column if exists stopped_at, drop column if exists for_owner;
grant insert, update, delete on horsegpt.stablebook_dna_orders to authenticated;
delete from core.graph_pathways where source_table = 'horse_papers';
delete from core.node_sources where home_table = 'horse_papers';
delete from horsegpt.setting_definitions where key in ('horse_papers_on', 'horse_papers_per_day', 'horse_papers_words', 'horse_dna_orders_on');
delete from horsegpt.system_settings where key in ('horse_papers_on', 'horse_papers_per_day', 'horse_papers_words', 'horse_dna_orders_on');
