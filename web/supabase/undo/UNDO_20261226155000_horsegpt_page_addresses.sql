-- Undo for 20261226155000_horsegpt_page_addresses: takes away its seven new functions and two Admin settings, and lets the old "List a HorsePage" form save again. Addresses members picked stay in the address book and open nothing until this is put back.
begin;
grant execute on function horsegpt.horsepages_publish(text, text, text) to authenticated;
drop function if exists horsegpt.horsepages_find(text);
drop function if exists horsegpt.horsepage_home(uuid);
drop function if exists horsegpt.my_horsepages();
drop function if exists horsegpt.horsepage_address(text,uuid,text);
drop function if exists horsegpt.horsepage_mine(text,uuid);
drop function if exists horsegpt.runs_business(uuid);
drop function if exists horsegpt.biz_need(boolean,text);
delete from horsegpt.setting_definitions where key in ('page_addresses_per_day', 'page_addresses_kept');
delete from horsegpt.system_settings where key in ('page_addresses_per_day', 'page_addresses_kept');
commit;
