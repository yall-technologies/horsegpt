-- Undo of 20261224212000_horsegpt_upload_wait.sql. The code works without the setting and then waits 10 minutes.
drop function if exists horsegpt.upload_wait_minutes();
delete from horsegpt.setting_definitions where key = 'upload_wait_minutes';
delete from horsegpt.system_settings where key = 'upload_wait_minutes';
