-- Undoes 20261226050000. Any change Admin made to a Tools number is lost; the calculators go back to the published start values in code.
drop function if exists horsegpt.units_saved();
delete from horsegpt.setting_definitions where app_id = 'tools' and left(key, 6) = 'tools_';
delete from horsegpt.system_settings where category = 'Tools' and left(key, 6) = 'tools_';
