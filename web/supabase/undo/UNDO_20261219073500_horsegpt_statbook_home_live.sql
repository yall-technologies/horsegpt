-- Undo for migrations/20261219073500_horsegpt_statbook_home_live.sql (StatBook results home and live board).
-- Removes only what that file added: the live and pin functions, the pin column and the nine settings.

drop function if exists horsegpt.results_live_now(int);
drop function if exists horsegpt.result_follows_count(text, text);
drop function if exists horsegpt.pin_result_follow(text, text, int);
alter table horsegpt.result_follows drop column if exists pin_order;
delete from horsegpt.system_settings where key in ('results_pins_max', 'results_live_window_hours', 'results_live_rows',
  'results_live_refresh_seconds', 'results_live_board_rows', 'results_timeline_rows', 'results_top_money_rows',
  'results_event_updates_rows', 'results_program_next');
