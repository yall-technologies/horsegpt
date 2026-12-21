-- Undo Layer 8E metafields.
drop view if exists horsegpt.field_definitions;
drop view if exists horsegpt.field_values;
drop function if exists horsegpt.field_definition_save(text, text, text, text, text, uuid, text);
drop function if exists horsegpt.field_value_save(uuid, uuid, text, text);
drop table if exists core.field_values;
drop function if exists core.sync_id_number();
drop table if exists core.field_definitions;
