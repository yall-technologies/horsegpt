-- Undo of 20261226169960_horsegpt_ai_monitor.sql. Put the older code back FIRST: the new Admin pages read these columns and settings.
-- Lost: how each saved run was sorted (right, handed on, unproven, wrong), its code version and question set, and what Admin changed in the targets.
-- A real AI chat run saved with the new form stays, with its passed and total. A paper reader run or a stand-in's run would then look like a real chat run, so those are taken out.
drop function if exists horsegpt.answer_test_save_run(jsonb, text, jsonb);
drop function if exists horsegpt.admin_ai_answers(integer);
drop function if exists horsegpt.admin_ai_speed(integer, text);
delete from horsegpt.setting_definitions where key like 'ai\_target\_%';
delete from horsegpt.system_settings where key like 'ai\_target\_%';
delete from horsegpt.answer_test_runs where kind = 'paper' or not real_ai;
drop index if exists horsegpt.answer_test_runs_saved_once;
alter table horsegpt.answer_test_results drop column if exists verdict;
alter table horsegpt.answer_test_runs drop constraint if exists answer_test_runs_sorted;
alter table horsegpt.answer_test_runs drop column if exists wrong, drop column if exists unproven, drop column if exists handed_on, drop column if exists right_count,
  drop column if exists test_set, drop column if exists code_version, drop column if exists real_ai, drop column if exists kind;
