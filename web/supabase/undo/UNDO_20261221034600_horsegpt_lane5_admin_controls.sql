-- Undo Lane 5 admin controls.
drop function if exists horsegpt.studio_set_control(text, boolean, text, text);
drop table if exists horsegpt.kill_switch_stepup;
drop table if exists horsegpt.view_as_sessions;
drop table if exists horsegpt.slo_rules;
drop table if exists horsegpt.evening_reports;
drop table if exists horsegpt.studio_controls;
