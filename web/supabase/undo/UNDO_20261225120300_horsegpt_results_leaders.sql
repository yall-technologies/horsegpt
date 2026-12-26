-- Undo of 20261225120300_horsegpt_results_leaders.sql. Put the older web version back first: the new one reads these settings.
delete from horsegpt.setting_definitions where app_id = 'results-standings' and key in ('results_leaders_shown', 'results_leaders_skip');
delete from horsegpt.system_settings where key in ('results_leaders_shown', 'results_leaders_skip');
delete from horsegpt.feature_flags where key = 'results_leaders';
