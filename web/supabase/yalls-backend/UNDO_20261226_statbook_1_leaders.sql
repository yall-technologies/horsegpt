-- Undo of 20261226_statbook_1_leaders.sql. Turn results_leaders off in Admin first. No result changes.
begin;
select cron.unschedule('horsegpt-leaders');
drop function if exists public.horsegpt_result_leaders(text, text, text, integer, text[], integer);
drop function if exists public.horsegpt_arena_leaders(text, text, text, text[], integer);
drop function if exists records.is_a_name(text, text[]);
drop function if exists records.read_leaders();
drop table if exists records.leader_rows, records.leader_cover, records.arena_leaders;
commit;
