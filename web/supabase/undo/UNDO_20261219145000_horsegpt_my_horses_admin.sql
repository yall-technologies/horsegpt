-- Undo for 20261219145000_horsegpt_my_horses_admin.sql (My Horses W10): drops the three admin reads and the setting.
drop function if exists horsegpt.admin_view_as_horses(uuid, text);
drop function if exists horsegpt.admin_chip_lookups();
drop function if exists horsegpt.admin_horse_fixes();
delete from horsegpt.system_settings where key = 'my_horses_admin_rows';
