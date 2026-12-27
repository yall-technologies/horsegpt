-- Undo of 20261227030300_horsegpt_crewpay_runs.sql. Drops only what that file added.

delete from core.node_sources where home_table in ('crew_runs', 'crew_run_lines');
drop function if exists horsegpt.crew_rule_on(text, text, date);
drop function if exists horsegpt.crew_week_split(numeric[], r horsegpt.crew_pay_rules);
drop function if exists horsegpt.crew_run_mine(uuid);
drop trigger if exists crew_setup_week on horsegpt.crew_setup;
drop function if exists horsegpt.crew_week_moved();
drop function if exists horsegpt.crew_week_first(p_starts integer, p_changes jsonb, p_day date);
drop function if exists horsegpt.crew_week_extra(p_crew uuid, p_first date, p_from date, p_through date, r horsegpt.crew_pay_rules);
drop function if exists horsegpt.crew_pay_words(l horsegpt.crew_run_lines, p_through date);
drop table if exists horsegpt.crew_run_lines, horsegpt.crew_runs;
drop function if exists horsegpt.crew_hours(p_barn uuid, p_from date, p_through date, p_tz text);
drop function if exists horsegpt.crew_hours_ok(p_entries uuid[], p_tz text);
drop function if exists horsegpt.crew_hours_undo(p_entry uuid);
drop function if exists horsegpt.crew_hours_fix(p_entry uuid, p_in timestamp with time zone, p_out timestamp with time zone, p_tz text);
drop function if exists horsegpt.crew_owed(p_crew uuid, p_through date);
drop function if exists horsegpt.crew_run_lines_fill(p_run uuid);
drop function if exists horsegpt.crew_run_start(p_barn uuid, p_from date, p_through date);
drop function if exists horsegpt.crew_run_adjust(p_line uuid, p_add bigint, p_add_why text, p_off bigint, p_off_why text);
drop function if exists horsegpt.crew_run_mark(p_run uuid, p_to text, p_paid_on date, p_paid_how text);
