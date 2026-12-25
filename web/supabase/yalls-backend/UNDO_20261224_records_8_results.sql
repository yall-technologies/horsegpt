-- Undo of 20261224_records_8_results.sql: drops the class reader and takes the horse, person, class and result columns off the shared list.
-- Lines a person added for those kinds go with them; records.rule_log keeps a copy of each.
begin;
drop function records.read_class_names();
drop function records.class_divisions(text, boolean);
drop function records.class_base(text);
drop function records.class_ages(text);
drop function records.class_plain(text);
drop function records.class_part(text, text, boolean);
drop table records.class_names;
drop table records.class_words;
delete from records.field_sources where entity_kind in ('horse', 'person', 'class', 'result');
delete from records.pick_rules where entity_kind in ('horse', 'person', 'class', 'result');
delete from records.fields where entity_kind in ('horse', 'person', 'class', 'result');
delete from records.settings where key = 'class_split_most';
alter table records.fields drop constraint fields_entity_kind_check;
alter table records.fields add constraint fields_entity_kind_check check (entity_kind in ('place', 'event', 'producer', 'horse', 'person'));
commit;
