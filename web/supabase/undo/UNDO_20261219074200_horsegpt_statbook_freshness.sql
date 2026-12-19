-- Undo for 20261219074200_horsegpt_statbook_freshness.sql. Removes only the two functions; the freshness columns belong
-- to 20261219073000 and go with its undo.
drop function if exists horsegpt.results_sources_local_seen(), horsegpt.results_source_seen(text, date, bigint);
