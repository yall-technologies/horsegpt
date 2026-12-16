-- UNDO for 20261216_horsegpt_business_directory.sql (yalls-backend). Removes only what that file added; raw.businesses is untouched.
drop function if exists public.horsegpt_business_search(text, text, text, text, text, integer, integer, text);
drop function if exists public.horsegpt_business_get(text, text);
drop function if exists public.horsegpt_business_facets(text);
drop function if exists public.horsegpt_business_phone_match(text, text, text);
drop function if exists horsegpt_read.business_name_is_person(text);
drop function if exists horsegpt_read.clean_url(text);
drop table if exists horsegpt_read.businesses;
