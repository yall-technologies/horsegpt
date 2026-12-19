-- Undo for 20261219074100_horsegpt_statbook_auto_checks.sql. Removes only what that file added; review rows of kind 'auto'
-- written while it ran are removed and the runs they held are worked out again.
drop trigger if exists app_runs_auto_check on horsegpt.app_runs;
create temp table _auto_held on commit drop as select distinct run_id from horsegpt.result_reviews where kind = 'auto';
delete from horsegpt.result_reviews where kind = 'auto';
select horsegpt.run_review_apply(run_id) from _auto_held;
drop function if exists horsegpt.my_held_runs(int), horsegpt.app_runs_auto_check(), horsegpt.run_auto_reasons(uuid),
  horsegpt.run_time_seconds(numeric, text);
