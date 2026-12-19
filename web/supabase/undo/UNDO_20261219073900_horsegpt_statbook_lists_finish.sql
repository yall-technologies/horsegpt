-- Undo of 20261219073900_horsegpt_statbook_lists_finish.sql: remove the sport check and put run_sources extra back
-- to empty where it still holds exactly what that file wrote.
drop trigger if exists sport_upload_sport_on on horsegpt.sport_result_uploads;
drop function if exists horsegpt.sport_upload_sport_on();
update horsegpt.results_lists set extra = '{}'::jsonb, updated_at = now()
where list_key = 'run_sources' and extra ? 'trust' and extra ? 'member_label' and (select count(*) from jsonb_object_keys(extra)) = 2;
