-- Undo for 20261219b_statbook_source_latest.sql (yalls-backend). Removes only the lookup that file added.
drop function if exists public.horsegpt_source_latest(text);
