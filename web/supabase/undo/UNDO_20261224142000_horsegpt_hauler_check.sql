-- Undoes 20261224142000. The hauling board stops showing federal records. The saved records are dropped; they can be read again from the government.
delete from core.node_sources where home_table = 'hauler_records';
drop table if exists horsegpt.hauler_records;
delete from horsegpt.setting_definitions where key in ('hauler_check_days', 'hauler_company_list', 'hauler_permission_list');
delete from horsegpt.system_settings where key in ('hauler_check_days', 'hauler_company_list', 'hauler_permission_list');
