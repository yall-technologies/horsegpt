-- Undo of 20261226080200_horsegpt_app_reviews.sql. Put the code back first: the screens call these functions.
-- What members wrote here goes with the tables; download it first if anyone used them.
drop function if exists horsegpt.admin_app_report_close(uuid, boolean, text);
drop function if exists horsegpt.admin_app_reports();
drop function if exists horsegpt.app_report_needs_other(uuid, uuid);
drop function if exists horsegpt.app_report(text, uuid, text, text);
drop function if exists horsegpt.app_ratings();
drop function if exists horsegpt.app_reviews_for(text);
drop function if exists horsegpt.app_review_delete(text);
drop function if exists horsegpt.app_review_save(text, integer, text);
drop table if exists horsegpt.app_reports;
drop table if exists horsegpt.app_reviews;
delete from core.node_sources where home_table in ('app_reports', 'app_reviews');
delete from horsegpt.setting_definitions where key in ('app_reviews_per_day', 'app_reviews_shown');
delete from horsegpt.system_settings where key in ('app_reviews_per_day', 'app_reviews_shown');
delete from horsegpt.feature_flags where key in ('app_reviews');
