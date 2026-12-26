-- Undo of 20261225120000_horsegpt_results_app_rules.sql. Put the older web version back first: the new one reads these settings.
delete from horsegpt.setting_definitions where app_id = 'results-standings' and key in ('results_rows_shown', 'results_form_runs');
delete from horsegpt.system_settings where key in ('results_rows_shown', 'results_form_runs');
