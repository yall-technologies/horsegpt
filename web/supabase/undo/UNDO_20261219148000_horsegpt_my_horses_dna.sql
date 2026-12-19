-- Undo for 20261219148000_horsegpt_my_horses_dna.sql (My Horses W12 DNA registry and picker size). Removes the
-- functions, read policies and settings. dna_orders and dna_order_events stay with their rows (unused).
drop function if exists horsegpt.dna_order_step(uuid, text, text, boolean, boolean, text);
drop function if exists horsegpt.dna_order_start(uuid, text);
drop policy if exists dna_order_events_read on horsegpt.dna_order_events;
drop policy if exists dna_orders_read on horsegpt.dna_orders;
delete from horsegpt.system_settings where key in ('dna_kit_price_cents', 'horse_picker_most');
