-- Undo for 20261226155800_horsegpt_teen_links: takes away its seven triggers and six functions. Links already made random stay random, and closed
-- addresses stay closed, so no name comes back.
begin;
drop trigger if exists zz_teen_link on horsegpt.profiles;
drop trigger if exists zz_teen_link on horsegpt.events;
drop trigger if exists zz_teen_link on horsegpt.learn_courses;
drop trigger if exists zz_teen_link on horsegpt.learn_lessons;
drop trigger if exists zz_teen_link on core.slug_history;
drop trigger if exists teen_owner_changed on ident.things;
drop trigger if exists zz_teen_age_changed on horsegpt.accounts;
drop function if exists horsegpt.teen_age_changed();
drop function if exists horsegpt.teen_links_fix(uuid);
drop function if exists core.teen_owner_changed();
drop function if exists core.named_addresses_close(uuid);
drop function if exists horsegpt.teen_link_guard();
drop function if exists horsegpt.random_link(text);
commit;
