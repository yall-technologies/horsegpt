-- Undoes 20261225220400. The staff page for videos stops working; nothing saved changes.
drop function if exists horsegpt.video_note_save(uuid, text, integer, text, jsonb, text);
drop function if exists horsegpt.admin_video_claim_answer(uuid, boolean, text);
drop function if exists horsegpt.admin_video_claims();
drop function if exists horsegpt.admin_video_clips_cut(uuid, jsonb, text);
drop function if exists horsegpt.admin_video_source_save(uuid, jsonb, text);
drop function if exists horsegpt.admin_video_sources();
drop function if exists horsegpt.admin_video_pattern_save(text, text, text, jsonb, boolean, integer, text);
drop function if exists horsegpt.admin_video_model_set(uuid, text, text, boolean, boolean, text);
drop function if exists horsegpt.admin_video_models();
drop function if exists horsegpt.admin_video_run_unhide(uuid, text);
drop function if exists horsegpt.admin_video_report_close(uuid, boolean, text);
drop function if exists horsegpt.admin_video_reports();
drop function if exists horsegpt.admin_video_runs_hidden();
drop function if exists horsegpt.admin_video_patterns();
drop function if exists horsegpt.video_admin_need();
