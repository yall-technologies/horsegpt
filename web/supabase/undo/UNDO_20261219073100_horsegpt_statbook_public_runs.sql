-- Undo for migrations/20261219073100_horsegpt_statbook_public_runs.sql (StatBook public by default). Removes only what
-- that file added. Runs keep every row; their old visibility column already holds the matching value (the trigger kept
-- it in step), so old code reads them as before. Members read every app_runs column again, as on main.

drop function if exists horsegpt.set_rider_name_choice(uuid, boolean);
drop function if exists horsegpt.results_parent_of(uuid);
drop table if exists horsegpt.result_rider_prefs;
drop function if exists horsegpt.results_public_view(text);
drop function if exists horsegpt.set_result_event_page(uuid, text, text, boolean);
drop table if exists horsegpt.result_event_pages;
drop policy if exists app_runs_public_read on horsegpt.app_runs;
revoke select on horsegpt.app_runs from anon;
drop function if exists horsegpt.run_public_ok(uuid, uuid, uuid);
drop policy if exists app_runs_audience_guard on horsegpt.app_runs;
drop function if exists horsegpt.my_run_fees();
grant select on horsegpt.app_runs to authenticated;
drop trigger if exists app_runs_audience_sync on horsegpt.app_runs;
drop function if exists horsegpt.app_runs_sync_audience();
alter table horsegpt.app_runs alter column visibility set default 'private';
drop function if exists horsegpt.run_visibility_default();
alter table horsegpt.app_runs drop column if exists audience;
