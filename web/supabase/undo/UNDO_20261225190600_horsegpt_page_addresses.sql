-- Undo for 20261225190600_horsegpt_page_addresses: puts back the functions that were there before and takes away the new ones. Addresses members picked stay in the address book and open nothing until this is put back.
begin;
drop function if exists horsegpt.horsepages_find(text);
drop function if exists horsegpt.horsepage_home(uuid);
drop function if exists horsegpt.my_horsepages();
drop function if exists horsegpt.horsepage_address(text,uuid,text);
drop function if exists horsegpt.horsepage_mine(text,uuid);
delete from horsegpt.setting_definitions where key in ('page_addresses_per_day', 'page_addresses_kept');
delete from horsegpt.system_settings where key in ('page_addresses_per_day', 'page_addresses_kept');
commit;
