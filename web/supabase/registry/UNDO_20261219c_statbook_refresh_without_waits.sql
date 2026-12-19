-- Undo for 20261219c_statbook_refresh_without_waits.sql (yalls-backend). Removes only the new function; the summary
-- tables and horsegpt_read.refresh_summaries() were never changed. Point the post-load refresh back at the old one first.
drop function if exists horsegpt_read.refresh_summaries_live();
