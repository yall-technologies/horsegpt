-- Undo waitlist lockbox contact and Turnstile setting.
drop function if exists horsegpt.save_waitlist_lead(text, text);
drop table if exists horsegpt_lockbox.waitlist_contacts;
delete from horsegpt.setting_definitions where key = 'turnstile_on';
delete from horsegpt.system_settings where key = 'turnstile_on';
