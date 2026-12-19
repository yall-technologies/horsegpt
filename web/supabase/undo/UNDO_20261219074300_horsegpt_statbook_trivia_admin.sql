-- Undo for 20261219074300_horsegpt_statbook_trivia_admin.sql. Removes only the function; questions already added stay.
drop function if exists horsegpt.admin_add_trivia(date, text, text[], int, text, text);
