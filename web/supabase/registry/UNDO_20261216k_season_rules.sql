-- Undo 20261216k_season_rules.sql, then re-run the refresh steps from the previous commit of 20261216_horsegpt_results_refresh_steps.sql.
drop function if exists horsegpt_read.season_for(text, date, text, text);
drop table if exists horsegpt_read.season_event_rules;
drop table if exists horsegpt_read.season_rules;
