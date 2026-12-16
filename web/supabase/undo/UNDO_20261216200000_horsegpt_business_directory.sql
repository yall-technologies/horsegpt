-- UNDO for 20261216200000_horsegpt_business_directory.sql (HorseGPT APP). Removes only what that file added.
drop function if exists horsegpt.service_directory_page(text, text, text, text, text, text, text[]);
drop function if exists horsegpt.service_directory_claim(uuid, uuid, boolean, integer, text);
drop function if exists horsegpt.service_directory_invite_listing(text);
drop function if exists horsegpt.admin_directory_invite(text, text);
drop function if exists horsegpt.directory_pages_for(text[]);
drop function if exists horsegpt.business_link_add(uuid, text);
drop function if exists horsegpt.business_link_remove(uuid);
drop function if exists horsegpt.business_link_respond(uuid, boolean);
drop function if exists horsegpt.business_link_summary(uuid);
drop function if exists horsegpt.directory_holder();
drop table if exists horsegpt.business_links, horsegpt.directory_claim_invites;
drop trigger if exists profiles_guard_directory_ref on horsegpt.profiles;
drop function if exists horsegpt.guard_directory_ref();
alter table horsegpt.profiles drop column if exists directory_ref;
