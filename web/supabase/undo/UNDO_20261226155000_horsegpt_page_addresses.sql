-- Undo for 20261226155000_horsegpt_page_addresses: takes away its twelve new functions and three Admin settings, lets the old "List a HorsePage" form save again, and lets owners write in the address book again. Addresses members picked stay in the address book and open nothing until this is put back. One that staff took away stays away.
begin;
grant insert, update on core.slug_history to authenticated;
grant execute on function horsegpt.horsepages_publish(text, text, text) to authenticated;
drop function if exists horsegpt.horsepages_find(text);
drop function if exists horsegpt.horsepage_home(text,text);
drop function if exists core.address_home(text,text);
drop function if exists horsegpt.my_horsepages();
drop function if exists horsegpt.admin_page_address_remove(text,text,text);
drop function if exists horsegpt.horsepage_address(text,uuid,text);
drop function if exists core.address_things(text,uuid);
drop function if exists horsegpt.horsepage_mine(text,uuid);
drop function if exists horsegpt.page_address_refused(text);
drop function if exists horsegpt.page_address_tidy(text);
drop function if exists horsegpt.runs_business(uuid);
drop function if exists horsegpt.biz_need(boolean,text);
delete from horsegpt.setting_definitions where key in ('page_addresses_per_day', 'page_addresses_kept', 'page_address_words');
delete from horsegpt.system_settings where key in ('page_addresses_per_day', 'page_addresses_kept', 'page_address_words');
commit;
