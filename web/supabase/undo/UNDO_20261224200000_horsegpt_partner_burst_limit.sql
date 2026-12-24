-- Undo 20261224200000. Removes the two functions, the setting and the column. Keys and the daily count stay.
drop function if exists horsegpt.api_key_take(text, text);
drop function if exists horsegpt.api_key_give_back(uuid);
delete from horsegpt.setting_definitions where key = 'partner_per_minute_limit';
delete from horsegpt.system_settings where key = 'partner_per_minute_limit';
alter table horsegpt.public_api_keys drop column if exists recent_calls;
