-- Undoes 20261226050100. Saved stall card choices are lost; the horses, contacts and vets they pointed at are untouched.
drop table if exists horsegpt.stall_cards;
delete from core.node_sources where home_table = 'stall_cards';
