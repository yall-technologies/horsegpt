-- Undo for 20261226169951_horsegpt_web_page_letters.sql: takes the setting away again. The older app code doesn't read it.
delete from horsegpt.setting_definitions where key = 'web_page_letters';
delete from horsegpt.system_settings where key = 'web_page_letters';
